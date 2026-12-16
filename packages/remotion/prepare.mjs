import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { writeBackdrop, writeInkTexture, writeLightInkTexture } from './backdrop.mjs';
import { writeHalftone } from './halftone.mjs';
import { writeScope } from './scope.mjs';
import { writeSpectrum } from './spectrum.mjs';
import { writeWaveform } from './waveform.mjs';

const FPS = 30;
const PUBLIC_DIR = 'public';

const { values } = parseArgs({
  options: {
    audio: { type: 'string' },
    photo: { type: 'string' },
    start: { type: 'string', default: '0' },
    duration: { type: 'string' },
  },
});
if (!values.audio || !values.photo) {
  console.error('usage: prepare.mjs --audio <file> --photo <file> [--start <sec>] [--duration <sec>]');
  process.exit(1);
}

mkdirSync(PUBLIC_DIR, { recursive: true });

const excerpt = values.duration ? ['-t', values.duration] : [];
execFileSync(
  'ffmpeg',
  [
    '-v',
    'error',
    '-y',
    '-ss',
    values.start,
    ...excerpt,
    '-i',
    values.audio,
    '-c:a',
    'pcm_s24le',
    `${PUBLIC_DIR}/audio.wav`,
  ],
  {
    stdio: 'inherit',
  },
);
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', values.photo, '-q:v', '2', `${PUBLIC_DIR}/photo.jpg`], {
  stdio: 'inherit',
});

writeHalftone(`${PUBLIC_DIR}/photo.jpg`, `${PUBLIC_DIR}/photo-halftone.png`);
writeBackdrop(`${PUBLIC_DIR}/photo.jpg`, `${PUBLIC_DIR}/backdrop.png`);
writeInkTexture(`${PUBLIC_DIR}/photo.jpg`, `${PUBLIC_DIR}/ink-texture.png`);
writeLightInkTexture(`${PUBLIC_DIR}/ink-texture.png`, `${PUBLIC_DIR}/ink-texture-light.png`);

const meta = await writeSpectrum(`${PUBLIC_DIR}/audio.wav`, PUBLIC_DIR, FPS);
const waveform = await writeWaveform(`${PUBLIC_DIR}/audio.wav`, PUBLIC_DIR);
await writeScope(`${PUBLIC_DIR}/audio.wav`, PUBLIC_DIR, FPS);
console.log(
  `${meta.frameCount} frames at ${meta.fps} fps, ${meta.bandCount} bands, ${waveform.columnCount} waveform columns`,
);
