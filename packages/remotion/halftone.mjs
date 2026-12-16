import { execFileSync } from 'node:child_process';

// baked at the poster layout's photo box size (PHOTO in src/poster/PosterVideo.tsx) so dots land 1:1 on output pixels
export const HALFTONE_WIDTH = 2360;
export const HALFTONE_HEIGHT = 980;
const DOT_PITCH = 5;
const ANGLE = Math.PI / 4;
const INK = [0xcd, 0xdc, 0xb0];
// a dark, sparse print: gamma sinks most tones to small crisp dots on bare paper, only real highlights grow solid
const CONTRAST = 1.6;
const GAMMA = 3.5;

/**
 * Writes the photo as a single-ink halftone: rotated dot screen, ink colour with coverage in alpha, so the paper
 * behind it shows through the gaps.
 * @param {string} photoPath
 * @param {string} outPath png
 */
export function writeHalftone(photoPath, outPath) {
  const [width, height] = [HALFTONE_WIDTH, HALFTONE_HEIGHT];
  const gray = execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-i',
      photoPath,
      '-vf',
      `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},format=gray`,
      '-f',
      'rawvideo',
      '-',
    ],
    { maxBuffer: width * height * 2 },
  );
  const tone = (x, y) => {
    const value = gray[Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))] / 255;
    return Math.min(1, Math.max(0, (value - 0.5) * CONTRAST + 0.5)) ** GAMMA;
  };

  const [cos, sin] = [Math.cos(ANGLE), Math.sin(ANGLE)];
  const rgba = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // into screen space, snap to the cell centre, and back out to sample the tone there
      const u = x * cos + y * sin;
      const v = -x * sin + y * cos;
      const cu = (Math.floor(u / DOT_PITCH) + 0.5) * DOT_PITCH;
      const cv = (Math.floor(v / DOT_PITCH) + 0.5) * DOT_PITCH;
      const cx = Math.round(cu * cos - cv * sin);
      const cy = Math.round(cu * sin + cv * cos);
      // dot area tracks tone; radius tops out past the half-diagonal so highlights fuse into solid ink
      const radius = Math.sqrt(tone(cx, cy)) * DOT_PITCH * 0.75;
      const distance = Math.hypot(u - cu, v - cv);
      const coverage = Math.min(1, Math.max(0, radius - distance + 0.5));
      const i = (y * width + x) * 4;
      rgba[i] = INK[0];
      rgba[i + 1] = INK[1];
      rgba[i + 2] = INK[2];
      rgba[i + 3] = Math.round(coverage * 255);
    }
  }
  execFileSync(
    'ffmpeg',
    ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${width}x${height}`, '-i', '-', outPath],
    { input: rgba },
  );
}
