import { useEffect, useRef, useState } from "react";
import videojs from "video.js";
import "video.js/dist/video-js.css";
import "videojs-hls-quality-selector";

const SEEK_SMALL = 5;
const SEEK_LARGE = 10;
const VOLUME_STEP = 0.1;

const isTyping = (el) =>
  el &&
  (el.tagName === "INPUT" ||
    el.tagName === "TEXTAREA" ||
    el.tagName === "SELECT" ||
    el.isContentEditable);

export default function VideoPlayer({ playlistURL, theater, onToggleTheater }) {
  const containerRef = useRef(null);
  const playerRef = useRef(null);
  const [hint, setHint] = useState(null);
  const hintTimer = useRef(null);

  const flash = (text) => {
    clearTimeout(hintTimer.current);
    setHint({ text, key: Date.now() });
    hintTimer.current = setTimeout(() => setHint(null), 650);
  };

  // create the player once; video.js removes its element on dispose,
  // so we create the <video> ourselves instead of rendering it with React
  useEffect(() => {
    const videoEl = document.createElement("video-js");
    videoEl.classList.add("vjs-big-play-centered", "vjs-theme-mono");
    containerRef.current.appendChild(videoEl);

    const player = videojs(videoEl, {
      controls: true,
      autoplay: true,
      preload: "auto",
      fill: true,
      playbackRates: [0.5, 0.75, 1, 1.25, 1.5, 2],
      controlBar: {
        skipButtons: { backward: SEEK_LARGE, forward: SEEK_LARGE },
      },
    });

    player.hlsQualitySelector?.({ displayCurrentQuality: true });

    // double-click toggles fullscreen (video.js default), click toggles play
    playerRef.current = player;

    return () => {
      player.dispose();
      playerRef.current = null;
    };
  }, []);

  // load a new source whenever the playlist changes
  useEffect(() => {
    const player = playerRef.current;
    if (!player || !playlistURL) return;
    player.src({ src: playlistURL, type: "application/x-mpegURL" });
    player.play()?.catch(() => {});
  }, [playlistURL]);

  // global keyboard shortcuts
  useEffect(() => {
    const onKey = (e) => {
      const player = playerRef.current;
      if (!player || isTyping(document.activeElement)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const seek = (delta) => {
        const duration = player.duration();
        let t = player.currentTime() + delta;
        if (Number.isFinite(duration)) t = Math.min(t, duration);
        player.currentTime(Math.max(0, t));
        flash(`${delta > 0 ? "+" : "−"}${Math.abs(delta)}s`);
      };

      const setVolume = (delta) => {
        const v = Math.min(1, Math.max(0, player.volume() + delta));
        player.volume(v);
        player.muted(v === 0);
        flash(`Volume ${Math.round(v * 100)}%`);
      };

      const key = e.key.toLowerCase();
      let handled = true;

      switch (key) {
        case " ":
        case "k":
          if (player.paused()) {
            player.play();
            flash("▶");
          } else {
            player.pause();
            flash("❚❚");
          }
          break;
        case "f":
          player.isFullscreen() ? player.exitFullscreen() : player.requestFullscreen();
          break;
        case "t":
          onToggleTheater?.();
          break;
        case "m":
          player.muted(!player.muted());
          flash(player.muted() ? "Muted" : "Unmuted");
          break;
        case "arrowleft":
          seek(-SEEK_SMALL);
          break;
        case "arrowright":
          seek(SEEK_SMALL);
          break;
        case "j":
          seek(-SEEK_LARGE);
          break;
        case "l":
          seek(SEEK_LARGE);
          break;
        case "arrowup":
          setVolume(VOLUME_STEP);
          break;
        case "arrowdown":
          setVolume(-VOLUME_STEP);
          break;
        default:
          // 0–9 jumps to 0%–90% of the video
          if (/^[0-9]$/.test(key) && Number.isFinite(player.duration())) {
            player.currentTime((player.duration() * Number(key)) / 10);
            flash(`${Number(key) * 10}%`);
          } else {
            handled = false;
          }
      }

      if (handled) e.preventDefault();
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onToggleTheater]);

  useEffect(() => () => clearTimeout(hintTimer.current), []);

  return (
    <div className={`player-shell ${theater ? "is-theater" : ""}`}>
      <div className="player-frame">
        <div ref={containerRef} className="player-mount" />
        {hint && (
          <div key={hint.key} className="player-hint">
            {hint.text}
          </div>
        )}
      </div>
    </div>
  );
}
