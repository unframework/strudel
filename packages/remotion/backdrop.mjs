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

/**
 * Writes the poster backdrop: one spot of the photo magnified until it is just soft shapes, in monochrome, squeezed
 * into a narrow dark range, with fine static grain on top.
 * @param {string} photoPath
 * @param {string} outPath png
 */
export function writeBackdrop(photoPath, outPath) {
  const crop = `crop=iw/${SPOT.zoom}:iw/${SPOT.zoom}*${HEIGHT / WIDTH}:(iw-iw/${SPOT.zoom})*${SPOT.x}:(ih-iw/${SPOT.zoom}*${HEIGHT / WIDTH})*${SPOT.y}`;
  const filters = [
    crop,
    `scale=${WIDTH}:${HEIGHT}:flags=bicubic`,
    'format=gray',
    `gblur=sigma=${BLUR_PX}`,
    `lut=c0='${LEVEL.floor}+val*${LEVEL.span}/255'`,
    `noise=alls=${NOISE}:allf=0`,
    'format=rgb24',
    `colorchannelmixer=bb=${BLUE_GAIN}`,
  ];
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', photoPath, '-vf', filters.join(','), outPath]);
}
