const express = require("express");
const router = express.Router();
const { generateHLS, stopHLS, ffmpegProcesses } = require("../services/hls.service");


router.post("/hls", async (req, res) => {
  try {
    const { url } = req.body;
    if (!url) {
      return res.status(400).json({ success: false, error: "Missing url" });
    }
    const { id, playlistPath } = await generateHLS(url);
    // build the URL from the request so it always matches the port the server runs on
    const playlistUrl = `${req.protocol}://${req.get("host")}${playlistPath}`;
    res.json({ success: true, streamId: id, playlistUrl });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post(
  "/hls/:id/stop",
  express.text({ type: "*/*" }),
  (req, res) => {
    console.log(" STOP HIT:", req.params.id, "time:", Date.now());
    stopHLS(req.params.id);
    res.status(200).end();
  }
);
router.post("/hls/:id/ping", (req, res) => {
  const entry = ffmpegProcesses.get(req.params.id);
  if (entry) {
    entry.lastSeen = Date.now();
  }
  res.status(200).end();
});


module.exports = router;
