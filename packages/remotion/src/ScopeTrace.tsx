import { useCurrentFrame } from 'remotion';
import { traceAt, useScope } from './scope';

const AMPLITUDE = 0.4;

/**
 * Focus bands as distances from the centre line, in viewBox units (height 1): the trace is sharp near the centre and
 * smears vertically, like a defocused beam, as it swings out. Each band fades in over [inFrom, inTo] and out over
 * [outFrom, outTo] so neighbouring bands cross-fade.
 */
const FOCUS_BANDS = [
  { blur: 0, strokeWidth: 4, inFrom: -1, inTo: -1, outFrom: 0.06, outTo: 0.14 },
  { blur: 0.02, strokeWidth: 8, inFrom: 0.06, inTo: 0.14, outFrom: 0.18, outTo: 0.28 },
  { blur: 0.06, strokeWidth: 14, inFrom: 0.18, inTo: 0.28, outFrom: 1, outTo: 1 },
];

/** Beam colour by distance from the centre line: quiet stretches stay dim blue, loud swings burn white. */
const BEAM_STOPS = [
  { distance: 0, color: '#2f7fe0' },
  { distance: 0.12, color: '#5cc8ff' },
  { distance: 0.24, color: '#bff3ff' },
  { distance: 0.34, color: '#ffffff' },
];

/** Halo that smears away from the centre line, in viewBox units: blur (x, y) and how far it drifts outward. */
const HALO = { strokeWidth: 5, blurX: 0.8, blurY: 0.06, drift: 0.05, opacity: 0.5 };

const RGB_TRIAD_PX = 18;
const SCANLINE_PX = 10;

/** Opacity stops for a band, mirrored around the centre line. */
function bandStops({ inFrom, inTo, outFrom, outTo }: (typeof FOCUS_BANDS)[number]) {
  const lower = [
    [inFrom, 0],
    [inTo, 1],
    [outFrom, 1],
    [outTo, 0],
  ].filter(([distance]) => distance >= 0 && distance <= 0.5);
  return [
    ...lower.map(([distance, opacity]) => [0.5 - distance, opacity]).reverse(),
    ...lower.map(([distance, opacity]) => [0.5 + distance, opacity]),
  ].map(([offset, opacity]) => ({ offset, opacity }));
}

/** Phosphor mask: RGB stripes and scanlines multiplied over the trace. */
const CrtGrille = () => (
  <>
    <div
      style={{
        position: 'absolute',
        inset: 0,
        mixBlendMode: 'multiply',
        backgroundImage: `repeating-linear-gradient(to right, #ffa0a0 0 ${RGB_TRIAD_PX / 3}px, #a0ffa0 0 ${(RGB_TRIAD_PX * 2) / 3}px, #a0a0ff 0 ${RGB_TRIAD_PX}px)`,
      }}
    />
    <div
      style={{
        position: 'absolute',
        inset: 0,
        mixBlendMode: 'multiply',
        backgroundImage: `repeating-linear-gradient(to bottom, #fff 0 ${SCANLINE_PX * 0.6}px, #aaa 0 ${SCANLINE_PX}px)`,
      }}
    />
  </>
);

/**
 * Triggered oscilloscope line of the frame's raw waveform, soft-clipped so loud hits stay inside the band, drawn as a
 * CRT: the beam brightens and blurs vertically toward the edges, its halo smears outward from the centre line, and a
 * phosphor grille sits over it. The scope composites on black and is screened onto the picture, so the grille only
 * shows where the beam is lit.
 */
export const ScopeTrace = ({ height }: { height: number }) => {
  const scope = useScope();
  const frame = useCurrentFrame();
  if (!scope) return null;

  const width = scope.pointCount - 1;
  const trace = traceAt(scope, frame);
  const points = Array.from(trace, (point, x) => `${x},${0.5 - Math.tanh(point / scope.typicalPeak) * AMPLITUDE}`).join(
    ' ',
  );
  const beamStops = [
    ...BEAM_STOPS.map(({ distance, color }) => ({ offset: 0.5 - distance, color })).reverse(),
    ...BEAM_STOPS.slice(1).map(({ distance, color }) => ({ offset: 0.5 + distance, color })),
  ];
  // generous filter region so blurs and the outward drift are not cut at the viewBox edge
  const region = { filterUnits: 'userSpaceOnUse', x: -width * 0.1, y: -0.5, width: width * 1.2, height: 2 } as const;
  const beam = (strokeWidth: number, filter?: string) => (
    <polyline
      points={points}
      fill="none"
      stroke="url(#beam)"
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
      filter={filter}
    />
  );

  return (
    <div
      style={{ position: 'relative', height, backgroundColor: 'black', mixBlendMode: 'screen', isolation: 'isolate' }}
    >
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${width} 1`}
        preserveAspectRatio="none"
        style={{ display: 'block', overflow: 'visible', filter: 'drop-shadow(0 0 4px #7fe3ff) brightness(1.3)' }}
      >
        <defs>
          <linearGradient id="beam" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="1">
            {beamStops.map(({ offset, color }) => (
              <stop key={offset} offset={offset} stopColor={color} />
            ))}
          </linearGradient>
          <linearGradient id="edge-fade" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="white" stopOpacity="0" />
            <stop offset="0.15" stopColor="white" />
            <stop offset="0.85" stopColor="white" />
            <stop offset="1" stopColor="white" stopOpacity="0" />
          </linearGradient>
          <mask id="edge-fade-mask" maskUnits="userSpaceOnUse" x={0} y={-0.5} width={width} height={2}>
            <rect x={0} y={-0.5} width={width} height={2} fill="url(#edge-fade)" />
          </mask>
          {[
            { id: 'up', y: -0.5, drift: -HALO.drift },
            { id: 'down', y: 0.5, drift: HALO.drift },
          ].map(({ id, y, drift }) => (
            <g key={id}>
              <clipPath id={`half-${id}`}>
                <rect x={-width} y={y} width={width * 3} height={1} />
              </clipPath>
              <filter id={`halo-${id}`} {...region}>
                <feGaussianBlur stdDeviation={`${HALO.blurX} ${HALO.blurY}`} />
                <feOffset dy={drift} />
              </filter>
            </g>
          ))}
          {FOCUS_BANDS.map((band, index) => (
            <g key={index}>
              <linearGradient id={`focus-${index}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="1">
                {bandStops(band).map(({ offset, opacity }) => (
                  <stop key={offset} offset={offset} stopColor="white" stopOpacity={opacity} />
                ))}
              </linearGradient>
              <mask id={`focus-mask-${index}`} maskUnits="userSpaceOnUse" x={0} y={0} width={width} height={1}>
                <rect x={0} y={0} width={width} height={1} fill={`url(#focus-${index})`} />
              </mask>
              <filter id={`defocus-${index}`} {...region}>
                <feGaussianBlur stdDeviation={`0 ${band.blur}`} />
              </filter>
            </g>
          ))}
        </defs>
        <g mask="url(#edge-fade-mask)">
          {['up', 'down'].map((id) => (
            <g key={id} clipPath={`url(#half-${id})`} opacity={HALO.opacity}>
              {beam(HALO.strokeWidth, `url(#halo-${id})`)}
            </g>
          ))}
          {FOCUS_BANDS.map((band, index) => (
            <g key={index} mask={`url(#focus-mask-${index})`}>
              {beam(band.strokeWidth, band.blur ? `url(#defocus-${index})` : undefined)}
            </g>
          ))}
        </g>
      </svg>
      <CrtGrille />
    </div>
  );
};
