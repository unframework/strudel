import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import FFT from 'fft.js';

const SAMPLE_RATE = 48000;
const WINDOW_SIZE = 8192;
const BAND_COUNT = 40;
const MIN_HZ = 30;
const MAX_HZ = 10000;
const FLOOR_DB = -64;
const CEILING_DB = -24;
const TILT_DB_PER_OCTAVE = 4.5;
const TILT_PIVOT_HZ = 1000;
const RELEASE_PER_FRAME = 0.88;

const hann = Float32Array.from(
  { length: WINDOW_SIZE },
  (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WINDOW_SIZE),
);

const binHz = SAMPLE_RATE / WINDOW_SIZE;
const bandBins = Array.from({ length: BAND_COUNT }, (_, band) => {
  const loHz = MIN_HZ * (MAX_HZ / MIN_HZ) ** (band / BAND_COUNT);
  const hiHz = MIN_HZ * (MAX_HZ / MIN_HZ) ** ((band + 1) / BAND_COUNT);
  const lo = Math.round(loHz / binHz);
  const tiltDb = TILT_DB_PER_OCTAVE * Math.log2(Math.sqrt(loHz * hiHz) / TILT_PIVOT_HZ);
  return { lo, hi: Math.max(lo, Math.round(hiHz / binHz)), tiltDb };
});

function createAnalyzer() {
  const fft = new FFT(WINDOW_SIZE);
  const windowed = new Float32Array(WINDOW_SIZE);
  const spectrum = fft.createComplexArray();
  const levels = new Float32Array(BAND_COUNT);

  return (samples) => {
    for (let i = 0; i < WINDOW_SIZE; i++) windowed[i] = samples[i] * hann[i];
    fft.realTransform(spectrum, windowed);

    const row = new Uint8Array(BAND_COUNT);
    bandBins.forEach(({ lo, hi, tiltDb }, band) => {
      let peak = 0;
      for (let bin = lo; bin <= hi; bin++) peak = Math.max(peak, Math.hypot(spectrum[2 * bin], spectrum[2 * bin + 1]));

      // Hann window: full-scale sine peaks at N/4
      const db = 20 * Math.log10((peak * 4) / WINDOW_SIZE + 1e-12) + tiltDb;
      const level = Math.min(1, Math.max(0, (db - FLOOR_DB) / (CEILING_DB - FLOOR_DB)));
      levels[band] = Math.max(level, levels[band] * RELEASE_PER_FRAME);
      row[band] = Math.round(levels[band] * 255);
    });
    return row;
  };
}

/**
 * Writes per-video-frame band levels (spectrum.bin, uint8 frame-major) and their layout (spectrum.json).
 * @param {string} audioPath
 * @param {string} outDir
 * @param {number} fps
 * @returns {Promise<object>} the spectrum.json contents
 */
export async function writeSpectrum(audioPath, outDir, fps) {
  const hop = SAMPLE_RATE / fps;
  const analyze = createAnalyzer();
  const out = createWriteStream(join(outDir, 'spectrum.bin'));

  let pending = new Float32Array(WINDOW_SIZE / 2);
  let carry = Buffer.alloc(0);
  let sampleCount = 0;
  let frameCount = 0;

  const append = (samples) => {
    const joined = new Float32Array(pending.length + samples.length);
    joined.set(pending);
    joined.set(samples, pending.length);
    pending = joined;
  };
  const drain = (targetFrames) => {
    while (pending.length >= WINDOW_SIZE && frameCount < targetFrames) {
      out.write(analyze(pending));
      pending = pending.subarray(hop);
      frameCount++;
    }
  };

  const ffmpeg = spawn(
    'ffmpeg',
    ['-v', 'error', '-i', audioPath, '-ac', '1', '-ar', `${SAMPLE_RATE}`, '-f', 'f32le', '-'],
    {
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  );
  for await (const chunk of ffmpeg.stdout) {
    const bytes = Buffer.concat([carry, chunk]);
    const usable = bytes.length - (bytes.length % 4);
    carry = bytes.subarray(usable);
    const samples = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + usable));
    sampleCount += samples.length;
    append(samples);
    drain(Infinity);
  }
  const exitCode = await new Promise((resolve) => ffmpeg.on('close', resolve));
  if (exitCode !== 0) throw new Error(`ffmpeg exited with ${exitCode} decoding ${audioPath}`);

  const totalFrames = Math.ceil(sampleCount / hop);
  append(new Float32Array(WINDOW_SIZE));
  drain(totalFrames);
  await new Promise((resolve, reject) => out.end((error) => (error ? reject(error) : resolve())));

  const meta = { fps, bandCount: BAND_COUNT, frameCount, minHz: MIN_HZ, maxHz: MAX_HZ };
  await writeFile(join(outDir, 'spectrum.json'), JSON.stringify(meta, null, 2));
  return meta;
}
