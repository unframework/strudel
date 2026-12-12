import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const SAMPLE_RATE = 48000;
const COLUMNS_PER_SECOND = 60;

/**
 * Writes the amplitude envelope (waveform.bin, uint8 [peak, rms] pairs per column) and its layout (waveform.json).
 * @param {string} audioPath
 * @param {string} outDir
 * @returns {Promise<object>} the waveform.json contents
 */
export async function writeWaveform(audioPath, outDir) {
  const hop = SAMPLE_RATE / COLUMNS_PER_SECOND;
  const out = createWriteStream(join(outDir, 'waveform.bin'));

  let carry = Buffer.alloc(0);
  let peak = 0;
  let sumSquares = 0;
  let filled = 0;
  let columnCount = 0;

  const flush = () => {
    const rms = Math.sqrt(sumSquares / Math.max(1, filled));
    out.write(Uint8Array.of(Math.round(Math.min(1, peak) * 255), Math.round(Math.min(1, rms) * 255)));
    columnCount++;
    peak = sumSquares = filled = 0;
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
    for (const sample of samples) {
      peak = Math.max(peak, Math.abs(sample));
      sumSquares += sample * sample;
      if (++filled === hop) flush();
    }
  }
  const exitCode = await new Promise((resolve) => ffmpeg.on('close', resolve));
  if (exitCode !== 0) throw new Error(`ffmpeg exited with ${exitCode} decoding ${audioPath}`);

  if (filled > 0) flush();
  await new Promise((resolve, reject) => out.end((error) => (error ? reject(error) : resolve())));

  const meta = { columnsPerSecond: COLUMNS_PER_SECOND, columnCount };
  await writeFile(join(outDir, 'waveform.json'), JSON.stringify(meta, null, 2));
  return meta;
}
