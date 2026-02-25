import { useCallback, useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import "../style/video-player.css";

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const REWIND_SECONDS = 10;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const value = Math.floor(seconds);
  const h = Math.floor(value / 3600);
  const m = Math.floor((value % 3600) / 60);
  const s = value % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");

  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${ss}`;
  }
  return `${mm}:${ss}`;
}

function formatBitrate(bitsPerSecond) {
  if (!bitsPerSecond || bitsPerSecond <= 0) return "";
  return `${(bitsPerSecond / 1_000_000).toFixed(1)} Mbps`;
}

export default function VideoPlayer({
  playlistURL,
  title = "Video Player",
  poster = "",
  autoPlay = false,
  preload = "metadata",
  onQualityChange,
  onSpeedChange,
  onError,
}) {
  const videoRef = useRef(null);
  const hlsRef = useRef(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedPercent, setBufferedPercent] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [qualities, setQualities] = useState([]);
  const [currentQualityIndex, setCurrentQualityIndex] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [usingNativeHls, setUsingNativeHls] = useState(false);
  const [retrySeed, setRetrySeed] = useState(0);

  const src = playlistURL;
  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;
  const buffered = clamp(Math.max(progressPercent, bufferedPercent), 0, 100);

  const resetPlayerState = useCallback(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setBufferedPercent(0);
    setQualities([]);
    setCurrentQualityIndex(-1);
    setError("");
    setLoading(true);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) {
      return;
    }

    const isMp4 = /\.mp4$/i.test(src);
    const canUseNativeHls = video.canPlayType("application/vnd.apple.mpegurl") !== "";
    const shouldUseNative = isMp4 || canUseNativeHls;

    let disposed = false;
    const handleMetadata = () => {
      if (disposed) return;
      setDuration(Number.isFinite(video.duration) ? video.duration : 0);
      setLoading(false);
    };
    const handlePlay = () => setIsPlaying(!video.paused);
    const handlePause = () => setIsPlaying(false);
    const handleEnded = () => setIsPlaying(false);
    const handleTimeUpdate = () => {
      if (disposed) return;
      setCurrentTime(video.currentTime || 0);
      if (Number.isFinite(video.duration) && video.duration > 0) {
        setDuration(video.duration);
      }
    };
    const handleProgress = () => {
      if (disposed || !Number.isFinite(video.duration) || video.duration <= 0) return;
      if (!video.buffered || video.buffered.length === 0) {
        setBufferedPercent(0);
        return;
      }
      const end = video.buffered.end(video.buffered.length - 1);
      setBufferedPercent(clamp((end / video.duration) * 100, 0, 100));
    };
    const handleWaiting = () => {
      if (!disposed) setLoading(true);
    };
    const handleCanPlay = () => {
      if (!disposed) setLoading(false);
    };

    resetPlayerState();
    video.muted = isMuted;
    video.volume = volume;
    video.playbackRate = playbackRate;
    video.preload = preload;

    video.addEventListener("loadedmetadata", handleMetadata);
    video.addEventListener("timeupdate", handleTimeUpdate);
    video.addEventListener("progress", handleProgress);
    video.addEventListener("play", handlePlay);
    video.addEventListener("pause", handlePause);
    video.addEventListener("ended", handleEnded);
    video.addEventListener("waiting", handleWaiting);
    video.addEventListener("canplay", handleCanPlay);

    if (shouldUseNative) {
      setUsingNativeHls(true);
      video.src = src;
      video.load();

      if (autoPlay) {
        video.play().catch(() => {});
      }

      handleCanPlay();
    } else if (Hls.isSupported()) {
      setUsingNativeHls(false);
      const hls = new Hls({ lowLatencyMode: true });
      hlsRef.current = hls;

      hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
        if (disposed) return;
        const available = (data && data.levels) || hls.levels || [];
        setQualities(
          available.map((level, index) => ({
            index,
            height: level.height,
            bitrate: level.bitrate,
          }))
        );
        setLoading(false);
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, () => {
        if (disposed) return;
        setCurrentQualityIndex(hls.currentLevel);
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (disposed) return;
        const msg =
          (data && data.details) ||
          (data && data.type) ||
          "Unable to initialize stream";
        const message = `Playback failed: ${msg}`;
        setError(message);
        setLoading(false);
        setIsPlaying(false);
        if (typeof onError === "function") onError(message);
      });

      hls.attachMedia(video);
      hls.on(Hls.Events.MEDIA_ATTACHED, () => {
        hls.loadSource(src);
        if (autoPlay) {
          video.play().catch(() => {});
        }
      });
    } else {
      const message =
        "HLS is not supported in this browser. Use Safari or a modern browser.";
      setError(message);
      setLoading(false);
      if (typeof onError === "function") onError(message);
    }

    return () => {
      disposed = true;
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }

      video.removeEventListener("loadedmetadata", handleMetadata);
      video.removeEventListener("timeupdate", handleTimeUpdate);
      video.removeEventListener("progress", handleProgress);
      video.removeEventListener("play", handlePlay);
      video.removeEventListener("pause", handlePause);
      video.removeEventListener("ended", handleEnded);
      video.removeEventListener("waiting", handleWaiting);
      video.removeEventListener("canplay", handleCanPlay);
      video.pause();
      video.src = "";
    };
  }, [src, preload, autoPlay, retrySeed, resetPlayerState, onError]);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video || loading || error) return;

    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  };

  const seekBy = (deltaSeconds) => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(duration) || duration <= 0) return;
    const nextTime = clamp(video.currentTime + deltaSeconds, 0, duration);
    video.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const seekTo = (nextValue) => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(duration) || duration <= 0) return;
    const nextTime = clamp(Number(nextValue), 0, duration);
    video.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const setRate = (rate) => {
    const video = videoRef.current;
    if (!video) return;
    const nextRate = Number(rate);
    video.playbackRate = nextRate;
    setPlaybackRate(nextRate);
    if (typeof onSpeedChange === "function") onSpeedChange(nextRate);
  };

  const setVolumeLevel = (nextVolume) => {
    const video = videoRef.current;
    if (!video) return;
    const v = Number(nextVolume);
    video.volume = clamp(v, 0, 1);
    setVolume(v);
    setIsMuted(v === 0);
    video.muted = v === 0;
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    const next = !isMuted;
    video.muted = next;
    setIsMuted(next);
    if (!next && volume === 0) {
      const fallback = 0.5;
      video.volume = fallback;
      setVolume(fallback);
    }
  };

  const setQuality = (value) => {
    const selected = Number(value);
    setCurrentQualityIndex(selected);
    if (usingNativeHls || !hlsRef.current) {
      return;
    }
    hlsRef.current.currentLevel = selected;
    if (typeof onQualityChange === "function") onQualityChange(selected);
  };

  const handleRetry = () => {
    setError("");
    setLoading(true);
    setCurrentTime(0);
    setDuration(0);
    setBufferedPercent(0);
    setIsPlaying(false);
    setRetrySeed((current) => current + 1);
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    video.muted = isMuted;
    video.volume = clamp(volume, 0, 1);
    video.playbackRate = playbackRate;
  }, [isMuted, volume, playbackRate]);

  useEffect(() => {
    const handleKeydown = (event) => {
      const tag = event.target.tagName;
      if (["INPUT", "SELECT", "TEXTAREA", "BUTTON"].includes(tag)) return;

      if (event.code === "Space") {
        event.preventDefault();
        togglePlay();
        return;
      }

      if (event.code === "ArrowLeft") {
        event.preventDefault();
        seekBy(-REWIND_SECONDS);
        return;
      }

      if (event.code === "ArrowRight") {
        event.preventDefault();
        seekBy(REWIND_SECONDS);
        return;
      }

      if (event.key === ",") {
        event.preventDefault();
        const idx = SPEED_OPTIONS.indexOf(playbackRate);
        const nextIdx = clamp(idx - 1, 0, SPEED_OPTIONS.length - 1);
        setRate(SPEED_OPTIONS[nextIdx]);
        return;
      }

      if (event.key === ".") {
        event.preventDefault();
        const idx = SPEED_OPTIONS.indexOf(playbackRate);
        const nextIdx = clamp(idx + 1, 0, SPEED_OPTIONS.length - 1);
        setRate(SPEED_OPTIONS[nextIdx]);
      }
    };

    window.addEventListener("keydown", handleKeydown);
    return () => window.removeEventListener("keydown", handleKeydown);
  }, [playbackRate]);

  if (!src) return null;

  return (
    <section className="custom-player-shell">
      <div className="custom-player">
        <div className="player-title">{title}</div>
        <div className="player-stage">
          <video
            ref={videoRef}
            key={`${src}-${retrySeed}`}
            className="video-surface"
            poster={poster}
            playsInline
            preload={preload}
            controls={false}
          />

          {loading && !error && (
            <div className="overlay overlay-loading">
              <div className="spinner" aria-hidden="true" />
            </div>
          )}

          {error && (
            <div className="overlay overlay-error">
              <h2>Playback issue</h2>
              <p>{error}</p>
              <button className="action-btn action-btn-retry" onClick={handleRetry} type="button">
                Retry
              </button>
            </div>
          )}
        </div>

        <div className="control-panel">
          <div className="progress-wrap">
            <input
              className="progress-track"
              type="range"
              min="0"
              max={duration || 0}
              step="0.1"
              value={currentTime}
              onChange={(event) => seekTo(event.target.value)}
              disabled={!duration || !!error || loading}
              aria-label="Seek bar"
              style={{
                background: `linear-gradient(
                  to right,
                  var(--accent) 0%,
                  var(--accent) ${progressPercent}%,
                  var(--buffered) ${progressPercent}%,
                  var(--buffered) ${buffered}%,
                  rgba(255, 255, 255, 0.08) ${buffered}%,
                  rgba(255, 255, 255, 0.08) 100%
                )`,
              }}
            />
            <div className="time-display">
              <span>{formatTime(currentTime)}</span>
              <span>/</span>
              <span>{formatTime(duration)}</span>
            </div>
          </div>

          <div className="control-row">
            <div className="group primary-controls">
              <button
                className="action-btn"
                onClick={() => seekBy(-REWIND_SECONDS)}
                disabled={!!error || loading}
                aria-label="Rewind 10 seconds"
              >
                -10s
              </button>
              <button className="action-btn action-btn-play" onClick={togglePlay} disabled={!!error || loading}>
                {isPlaying ? "Pause" : "Play"}
              </button>
              <button
                className="action-btn"
                onClick={() => seekBy(REWIND_SECONDS)}
                disabled={!!error || loading}
                aria-label="Forward 10 seconds"
              >
                +10s
              </button>
            </div>

            <div className="group secondary-controls">
              <button
                className="action-btn"
                onClick={toggleMute}
                disabled={!!error || loading}
                aria-label={isMuted ? "Unmute" : "Mute"}
              >
                {isMuted ? "Muted" : "Volume"}
              </button>

              <input
                className="volume-slider"
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={isMuted ? 0 : volume}
                onChange={(event) => setVolumeLevel(event.target.value)}
                disabled={!!error || loading}
                aria-label="Volume"
              />

              <label className="select-group">
                <span>Speed</span>
                <select
                  className="control-select"
                  value={playbackRate}
                  onChange={(event) => setRate(event.target.value)}
                  disabled={!!error || loading}
                  aria-label="Playback speed"
                >
                  {SPEED_OPTIONS.map((rate) => (
                    <option key={rate} value={rate}>
                      {rate}x
                    </option>
                  ))}
                </select>
              </label>

              <label className="select-group">
                <span>Quality</span>
                <select
                  className="control-select"
                  value={currentQualityIndex}
                  onChange={(event) => setQuality(event.target.value)}
                  disabled={usingNativeHls || !!error || loading || qualities.length === 0}
                  aria-label="Quality"
                >
                  <option value={-1}>Auto</option>
                  {qualities.map((level) => {
                    const resolution = level.height ? `${level.height}p` : "Unknown";
                    const bitrate = formatBitrate(level.bitrate);
                    const text = bitrate ? `${resolution} (${bitrate})` : resolution;
                    return (
                      <option key={level.index} value={level.index}>
                        {text}
                      </option>
                    );
                  })}
                </select>
              </label>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
