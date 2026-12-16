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

/** One spot of the photo magnified until it is just soft monochrome shapes, at the frame size. */
const magnifiedSpot = () => [
  `crop=iw/${SPOT.zoom}:iw/${SPOT.zoom}*${HEIGHT / WIDTH}:(iw-iw/${SPOT.zoom})*${SPOT.x}:(ih-iw/${SPOT.zoom}*${HEIGHT / WIDTH})*${SPOT.y}`,
  `scale=${WIDTH}:${HEIGHT}:flags=bicubic`,
  'format=gray',
  `gblur=sigma=${BLUR_PX}`,
];

/**
 * Writes the poster backdrop: the magnified spot squeezed into a narrow dark range, with fine static grain on top.
 * @param {string} photoPath
 * @param {string} outPath png
 */
export function writeBackdrop(photoPath, outPath) {
  const filters = [
    ...magnifiedSpot(),
    `lut=c0='${LEVEL.floor}+val*${LEVEL.span}/255'`,
    `noise=alls=${NOISE}:allf=0`,
    'format=rgb24',
    `colorchannelmixer=bb=${BLUE_GAIN}`,
  ];
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', photoPath, '-vf', filters.join(','), outPath]);
}

/**
 * Writes the ink texture: the same magnified spot as the backdrop, without its grain, stretched to full contrast and
 * then squeezed into a bright range, for use as a luminance mask that only slightly thins the ink in the dark shapes.
 * @param {string} photoPath
 * @param {string} outPath png
 */
export function writeInkTexture(photoPath, outPath) {
  const filters = [
    ...magnifiedSpot(),
    'normalize=smoothing=0',
    // normalize works in rgb
    'format=gray',
    `lut=c0='${INK_LEVEL.floor}+val*${INK_LEVEL.span}/255'`,
  ];
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', photoPath, '-vf', filters.join(','), outPath]);
}
