import { useCallback, useEffect, useRef, useState } from "react";
import StreamForm from "./components/StreamForm";
import VideoPlayer from "./components/videoPlayer";
import { startHLS, stopHLS } from "./services/api";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000";

function App() {
  const [playlistURL, setPlaylistURL] = useState(null);
  const [streamId, setStreamId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const streamIdRef = useRef(null);
  const pingRef = useRef(null);

  const stopActiveStream = useCallback(async () => {
    const id = streamIdRef.current;
    if (!id) return;

    try {
      await stopHLS(id);
    } catch {
      // best effort cleanup
    } finally {
      streamIdRef.current = null;
      setStreamId((current) => (current === id ? null : current));
    }
  }, []);

  const handleStart = async (url) => {
    if (!url) return;

    setError("");

    if (streamIdRef.current) {
      await stopActiveStream();
    }

    setLoading(true);
    setPlaylistURL(null);
    setStreamId(null);

    try {
      const data = await startHLS(url);
      const id = data.id || data.streamId;

      if (!data.playlistUrl || !id) {
        throw new Error("Invalid streaming response.");
      }

      setPlaylistURL(data.playlistUrl);
      setStreamId(id);
      streamIdRef.current = id;
    } catch (err) {
      setError(err?.message || "Failed to start streaming");
      setPlaylistURL(null);
      setStreamId(null);
      streamIdRef.current = null;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!streamId) return;

    const interval = setInterval(() => {
      fetch(`${API_BASE_URL}/api/hls/${streamId}/ping`, {
        method: "POST",
        keepalive: true,
      }).catch(() => {});
    }, 15000);

    pingRef.current = interval;

    return () => {
      clearInterval(interval);
      if (pingRef.current === interval) {
        pingRef.current = null;
      }
    };
  }, [streamId]);

  useEffect(() => {
    return () => {
      if (pingRef.current) {
        clearInterval(pingRef.current);
      }
      stopActiveStream();
    };
  }, [stopActiveStream]);

  return (
    <div className="container">
      <div className="card">
        <div className="title">PlayThrough</div>
        <StreamForm onStart={handleStart} />
        {loading && <div className="status">Preparing to stream....</div>}
        {error && <div className="status error">{error}</div>}
        <VideoPlayer
          playlistURL={playlistURL}
          title="PlayThrough Stream"
          autoPlay={false}
          preload="metadata"
          onError={(message) => setError(message)}
          onQualityChange={(level) => {
            console.log("Quality changed:", level);
          }}
          onSpeedChange={(rate) => {
            console.log(`Speed changed: ${rate}x`);
          }}
        />
      </div>
    </div>
  );
}

export default App;
