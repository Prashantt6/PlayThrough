import { useCallback, useEffect, useState } from "react";
import StreamForm from "./components/StreamForm";
import VideoPlayer from "./components/videoPlayer";
import { startHLS } from "./services/api";

function App() {
  const [playlistURL, setPlaylistURL] = useState(null);
  const [streamId, setStreamId] = useState(null);
  const [sourceURL, setSourceURL] = useState("");
  const [loading, setLoading] = useState(false);
  const [theater, setTheater] = useState(true);

  const handleStart = async (url) => {
    try {
      setLoading(true);
      const data = await startHLS(url);
      setPlaylistURL(data.playlistUrl);
      setStreamId(data.streamId);
      setSourceURL(url);
    } catch (err) {
      alert("Failed to start streaming");
    } finally {
      setLoading(false);
    }
  };

  const toggleTheater = useCallback(() => setTheater((t) => !t), []);

  useEffect(() => {
    if (!streamId) return;

    const interval = setInterval(() => {
      fetch(`http://localhost:3000/api/hls/${streamId}/ping`, {
        method: "POST",
        keepalive: true,
      }).catch(() => {});
    }, 15000);

    return () => clearInterval(interval);
  }, [streamId]);

  // landing: centered card until the first stream starts
  if (!playlistURL) {
    return (
      <div className="container">
        <div className="card">
          <div className="title">PlayThrough</div>
          <StreamForm onStart={handleStart} />
          {loading && <div className="status">Preparing to stream....</div>}
        </div>
      </div>
    );
  }

  // watch page: top bar, large player, details below
  return (
    <div className="watch">
      <header className="topbar">
        <div className="brand">PlayThrough</div>
        <div className="topbar-form">
          <StreamForm onStart={handleStart} compact />
        </div>
        <div className="topbar-status">{loading ? "Preparing…" : ""}</div>
      </header>

      <VideoPlayer
        playlistURL={playlistURL}
        theater={theater}
        onToggleTheater={toggleTheater}
      />

      <section className={`details ${theater ? "is-theater" : ""}`}>
        <div className="details-head">
          <div className="now-playing" title={sourceURL}>
            {sourceURL}
          </div>
          <button className="ghost-btn" onClick={toggleTheater}>
            {theater ? "Default view" : "Theater mode"}
          </button>
        </div>
      </section>
    </div>
  );
}

export default App;
