import { useState } from "react";

export default function StreamForm({ onStart, compact = false }) {
  const [url, setUrl] = useState("");
  const [format, setFormat] = useState("mp4");

  const submit = (e) => {
    e.preventDefault();
    if (!url) return;
    // release focus so keyboard shortcuts reach the player
    document.activeElement?.blur();
    onStart(url, format);
  };

  return (
    <form onSubmit={submit} className={compact ? "stream-form compact" : "stream-form"}>
      <div className="input-wrapper">
        <input
          placeholder={compact ? "Paste another video URL" : "Watch any video by pasting its URL here"}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <button type="submit" aria-label="Start streaming">➜</button>
      </div>

      {!compact && (
        <div className="format-buttons">
          {["mp4", "mkv", "hls"].map((f) => (
            <button
              type="button"
              key={f}
              className={format === f ? "active" : ""}
              onClick={() => setFormat(f)}
            >
              {f}
            </button>
          ))}
        </div>
      )}
    </form>
  );
}
