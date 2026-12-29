import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const SAMPLE_RATE = 48000;
const DECIMATION = 4;
const POINT_COUNT = 512;
const WINDOW_SIZE = POINT_COUNT * DECIMATION;
// how far past the frame start to look for a rising zero crossing to lock the trace onto
const TRIGGER_SEARCH = 1024;

/** Downsamples by box-averaging so the trace is not aliased hash. */
function decimate(samples, start) {
  const points = new Int16Array(POINT_COUNT);
  for (let p = 0; p < POINT_COUNT; p++) {
    let sum = 0;
    for (let i = 0; i < DECIMATION; i++) sum += samples[start + p * DECIMATION + i];
    points[p] = Math.round(Math.max(-1, Math.min(1, sum / DECIMATION)) * 32767);
  }
  return points;
}

function triggerOffset(samples) {
  for (let i = 1; i < TRIGGER_SEARCH; i++) if (samples[i - 1] < 0 && samples[i] >= 0) return i;
  return 0;
}

/**
 * Writes one triggered oscilloscope trace per video frame (scope.bin, int16 frame-major) and its layout (scope.json).
 * @param {string} audioPath
 * @param {string} outDir
 * @param {number} fps
 * @returns {Promise<object>} the scope.json contents
 */
export async function writeScope(audioPath, outDir, fps) {
  const hop = SAMPLE_RATE / fps;
  const needed = TRIGGER_SEARCH + WINDOW_SIZE;
  const out = createWriteStream(join(outDir, 'scope.bin'));

  let pending = new Float32Array(0);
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
    while (pending.length >= needed && frameCount < targetFrames) {
      const points = decimate(pending, triggerOffset(pending));
      out.write(new Uint8Array(points.buffer));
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
  append(new Float32Array(needed));
  drain(totalFrames);
  await new Promise((resolve, reject) => out.end((error) => (error ? reject(error) : resolve())));

  const meta = { fps, pointCount: POINT_COUNT, frameCount };
  await writeFile(join(outDir, 'scope.json'), JSON.stringify(meta, null, 2));
  return meta;
}
