# @strudel/remotion

Renders a recorded set as a video: a print-poster layout with a halftone event photo, a triggered scope trace and a whole-track progress waveform, all baked from the recording.

```bash
pnpm prepare-set --audio set.wav --photo photo.jpg [--start 3600 --duration 8]
pnpm studio            # live preview
pnpm still             # out/still.png
pnpm render            # out/set.mov (SetPoster, 24-bit PCM audio)
pnpm render-spectrum   # out/spectrum.mp4 (older Set composition, AAC 384k)
```

`prepare-set` fills `public/` with the audio excerpt, the photo, its halftone and backdrop textures, and per-frame scope, spectrum and waveform data, so the composition never decodes audio in the browser. Prepare the whole set even to test a short stretch (render it with `--frames`), since the progress waveform spans whatever was prepared. `render` encodes silent video and then muxes the prepared WAV with ffmpeg, copying its PCM into a `.mov` so the upload carries lossless audio and YouTube transcodes it only once.

The scope plots the (L+R)/√2 mono sum: 2048 samples (42.7 ms at 48 kHz) per frame, box-averaged down to 512 points, starting at the first rising zero crossing and drawn as `tanh(x / p90)`, where p90 is the 90th-percentile frame peak across the set.
