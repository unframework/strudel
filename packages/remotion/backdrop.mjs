import { execFileSync } from 'node:child_process';

// the poster composition's frame size
const WIDTH = 2560;
const HEIGHT = 1440;
// which part of the photo to blow up, as fractions of its size, and by how much
const SPOT = { x: 0.62, y: 0.4, zoom: 10 };
const BLUR_PX = 14;
// output luma range: the backdrop only ever shifts between near-black values
const LEVEL = { floor: 8, span: 16 };
// slight warm cast to match the paper ink
const BLUE_GAIN = 0.9;
const NOISE = 6;
// ink texture mask range: ink keeps at least floor/255 of its opacity
const INK_LEVEL = { floor: 130, span: 125 };
// extra texture on every side for the mask to drift over; matches INK_TEXTURE_MARGIN in PosterVideo.tsx
const INK_MARGIN = 320;

/**
 * One spot of the photo magnified until it is just soft monochrome shapes, at the frame size plus `margin` on every
 * side, showing that much more of the photo around the spot at the same magnification.
 */
const magnifiedSpot = (margin) => {
  const width = WIDTH + 2 * margin;
  const height = HEIGHT + 2 * margin;
  const cropWidth = `iw/${SPOT.zoom}*${width / WIDTH}`;
  const cropHeight = `iw/${SPOT.zoom}*${height / WIDTH}`;
  return [
    `crop=${cropWidth}:${cropHeight}:(iw-${cropWidth})*${SPOT.x}:(ih-${cropHeight})*${SPOT.y}`,
    `scale=${width}:${height}:flags=bicubic`,
    'format=gray',
    `gblur=sigma=${BLUR_PX}`,
  ];
};

/**
 * Writes the poster backdrop: the magnified spot squeezed into a narrow dark range, with fine static grain on top.
 * @param {string} photoPath
 * @param {string} outPath png
 */
export function writeBackdrop(photoPath, outPath) {
  const filters = [
    ...magnifiedSpot(0),
    `lut=c0='${LEVEL.floor}+val*${LEVEL.span}/255'`,
    `noise=alls=${NOISE}:allf=0`,
    'format=rgb24',
    `colorchannelmixer=bb=${BLUE_GAIN}`,
  ];
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', photoPath, '-vf', filters.join(','), outPath]);
}

/**
 * Writes the ink texture: the backdrop's magnified spot with INK_MARGIN to spare and without its grain, stretched to
 * full contrast and then squeezed into a bright range, for use as a luminance mask that only slightly thins the ink in
 * the dark shapes.
 * @param {string} photoPath
 * @param {string} outPath png
 */
export function writeInkTexture(photoPath, outPath) {
  const filters = [
    ...magnifiedSpot(INK_MARGIN),
    'normalize=smoothing=0',
    // normalize works in rgb
    'format=gray',
    `lut=c0='${INK_LEVEL.floor}+val*${INK_LEVEL.span}/255'`,
  ];
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', photoPath, '-vf', filters.join(','), outPath]);
}

/**
 * Writes a lighter copy of the ink texture, keeping 1 - (1 - a)^2 of the ink where the original keeps a: still follows
 * the shapes but leaves thin light type readable.
 * @param {string} inkTexturePath png from writeInkTexture
 * @param {string} outPath png
 */
export function writeLightInkTexture(inkTexturePath, outPath) {
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-i',
    inkTexturePath,
    '-vf',
    `lut=c0='255-(255-val)*(255-val)/255'`,
    outPath,
  ]);
}
