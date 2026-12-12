# @strudel/remotion

Renders a recorded set as a video: an event photo with a spectrum visualizer baked from the recording.

```bash
pnpm prepare-set --audio set.wav --photo photo.jpg [--start 3600 --duration 8]
pnpm studio   # live preview
pnpm render   # out/set.mp4
```

`prepare-set` fills `public/` with the audio excerpt, the photo and a precomputed spectrum (one row of log-spaced band levels per video frame), so the composition never decodes audio in the browser. `render` encodes silent video and then muxes the WAV with ffmpeg at AAC 384k, keeping the audio path out of Remotion.
