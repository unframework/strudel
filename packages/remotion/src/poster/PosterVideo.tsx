import { noise2D } from '@remotion/noise';
import type { ReactNode } from 'react';
import { AbsoluteFill, Audio, Img, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { z } from 'zod';
import { PLEX_MONO } from './fonts';
import { InkProgress } from './InkProgress';
import { InkScope } from './InkScope';
import { MINT, PAPER, TITLE_WHITE } from './palette';

const FRAME = { width: 2560, height: 1440 };
// size matches HALFTONE_WIDTH/HEIGHT in halftone.mjs so the dot screen lands 1:1 on output pixels; same margin on top
// as on the sides
const PHOTO = { x: 100, y: 100, width: 2360, height: 980 };
const PROGRESS = { width: 1040, height: 44, y: PHOTO.y + PHOTO.height + 50 };
const SCOPE = { width: 1040, height: 122, y: PROGRESS.y + PROGRESS.height + 24 };
// right-aligned with the photo frame, which sits PHOTO.x in from both sides
const SCOPE_X = PHOTO.x + PHOTO.width - SCOPE.width;
const TEXT_PX = 24;
const CAPTION_GAP = 14;
// header tags sit inside the photo, this far in from its top corners
const TAG_INSET = 25;
const TAG_PADDING = '10px 14px';
// dims the baked ink as displayed, leaving the dot pattern's contrast as baked
const PHOTO_BRIGHTNESS = 0.65;
const CROSSHAIR_PX = 56;
const ARTIST_PX = 96;
const TITLE_PX = 44;
// the L's left side bearing at ARTIST_PX reads as an indent against the title line
const ARTIST_NUDGE_PX = 7;
// lifts the title off the scope box's bottom edge so it clears REC ID by a bit more than the gap between title lines
const TITLE_LIFT_PX = 11;

export const posterVideoSchema = z.object({
  tagLeft: z.string(),
  tagRight: z.string(),
  scopeLeft: z.string(),
  scopeRight: z.string(),
  artist: z.string(),
  title: z.string(),
  recId: z.string(),
});

const Crosshair = ({ x, y }: { x: number; y: number }) => (
  <svg
    width={CROSSHAIR_PX}
    height={CROSSHAIR_PX}
    style={{ position: 'absolute', left: x - CROSSHAIR_PX / 2, top: y - CROSSHAIR_PX / 2, filter: SMEAR }}
  >
    <path
      d={`M${CROSSHAIR_PX / 2} 0V${CROSSHAIR_PX}M0 ${CROSSHAIR_PX / 2}H${CROSSHAIR_PX}`}
      stroke={MINT}
      strokeWidth={4}
    />
  </svg>
);

/**
 * Print-press drag: a copy of each mark blurred mostly horizontally, evenly both ways, under the crisp original. Applied
 * to text, registration marks and the scope box through the CSS `filter` below.
 */
const SmearFilter = () => (
  <svg width={0} height={0} style={{ position: 'absolute' }}>
    <filter id="smear" x="-30%" y="-10%" width="160%" height="120%">
      <feGaussianBlur in="SourceGraphic" stdDeviation="4 0.6" />
      <feComponentTransfer result="drag">
        <feFuncA type="linear" slope={0.85} />
      </feComponentTransfer>
      <feMerge>
        <feMergeNode in="drag" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  </svg>
);
const SMEAR = 'url(#smear)';

/** Faintly darker toward the edges, so the middle of the sheet reads as lit. */
const VIGNETTE = 'radial-gradient(ellipse 60% 60% at 50% 50%, transparent, rgba(0, 0, 0, 0.35))';

const label = {
  fontFamily: PLEX_MONO,
  fontWeight: 500,
  fontSize: TEXT_PX,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  color: MINT,
  filter: SMEAR,
} as const;

/** One line of text CAPTION_GAP below a box: `left` flush with its left edge, `right` flush with its right edge. */
const BoxCaption = (props: { x: number; width: number; bottom: number; left: string; right: string }) => (
  <div
    style={{
      ...label,
      position: 'absolute',
      left: props.x,
      top: props.bottom + CAPTION_GAP,
      width: props.width,
      // no leading, so CAPTION_GAP is the visible gap
      lineHeight: 1,
      display: 'flex',
      justifyContent: 'space-between',
    }}
  >
    <span>{props.left}</span>
    <span>{props.right}</span>
  </div>
);

/**
 * Text on a patch cut through the photo to the backdrop, TAG_INSET in from one of its top corners. The patch paints
 * the same backdrop layers as the frame, pinned to the frame's corner on the tag's side so they line up. Rendered twice:
 * as the `patch` under the ink layer, with the text only holding its size, then as the text alone inside the ink layer.
 */
const CornerTag = ({ corner, text, patch }: { corner: 'left' | 'right'; text: string; patch: boolean }) => {
  const inset = { x: PHOTO.x + TAG_INSET, y: PHOTO.y + TAG_INSET };
  return (
    <div
      style={{
        position: 'absolute',
        top: inset.y,
        [corner]: inset.x,
        padding: TAG_PADDING,
        ...(patch && {
          backgroundColor: PAPER,
          backgroundImage: `${VIGNETTE}, url(${staticFile('backdrop.png')})`,
          backgroundSize: `${FRAME.width}px ${FRAME.height}px`,
          backgroundPosition: `${corner} ${-inset.x}px top ${-inset.y}px`,
        }),
      }}
    >
      <div style={{ ...label, lineHeight: 1, visibility: patch ? 'hidden' : 'visible' }}>{text}</div>
    </div>
  );
};

// both match INK_MARGIN in backdrop.mjs
const INK_TEXTURE = { full: staticFile('ink-texture.png'), light: staticFile('ink-texture-light.png') };
const INK_TEXTURE_MARGIN = 320;
/** How far and how quickly the ink texture wanders under the marks, staying within its margin. */
const INK_DRIFT = { px: 300, perSecond: 0.012 };

/**
 * Thins all text and linework slightly along the backdrop's soft shapes, as if inked onto the same uneven sheet, with
 * the texture slowly wandering under the marks. The artist and title take the light texture to stay readable.
 */
const InkLayer = ({ texture, children }: { texture: keyof typeof INK_TEXTURE; children: ReactNode }) => {
  const t = (useCurrentFrame() / useVideoConfig().fps) * INK_DRIFT.perSecond;
  const drift = { x: noise2D('ink-x', t, 0) * INK_DRIFT.px, y: noise2D('ink-y', t, 0) * INK_DRIFT.px };
  return (
    <AbsoluteFill
      style={{
        maskImage: `url(${INK_TEXTURE[texture]})`,
        maskMode: 'luminance',
        maskSize: `${FRAME.width + 2 * INK_TEXTURE_MARGIN}px ${FRAME.height + 2 * INK_TEXTURE_MARGIN}px`,
        maskPosition: `${drift.x - INK_TEXTURE_MARGIN}px ${drift.y - INK_TEXTURE_MARGIN}px`,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

/** Tint copy strength, and its hue range: sepia lands near orange, so these rotations reach blue through violet. */
const SHEEN = { opacity: 0.5, saturate: 4, hueDeg: { from: 160, to: 215 }, perSecond: 0.02 };

type Area = { x: number; y: number; width: number; height: number };

/**
 * Nudges near-grey ink toward blue and violet in patches, like a thin-film sheen: a colourised copy of the marks laid
 * over them, masked by the ink texture on its own drift so the tint gathers and thins independently of the ink. The
 * copy is clipped to `area` (frame coordinates, covering the marks and their smear), since its filter and mask are
 * computed over the whole layer.
 */
const Sheen = ({ area, children }: { area: Area; children: ReactNode }) => {
  const t = (useCurrentFrame() / useVideoConfig().fps) * SHEEN.perSecond;
  const drift = { x: noise2D('sheen-x', t, 0) * INK_DRIFT.px, y: noise2D('sheen-y', t, 0) * INK_DRIFT.px };
  const hue = SHEEN.hueDeg.from + ((noise2D('sheen-hue', t, 0) + 1) / 2) * (SHEEN.hueDeg.to - SHEEN.hueDeg.from);
  return (
    <>
      {children}
      <div
        style={{
          position: 'absolute',
          left: area.x,
          top: area.y,
          width: area.width,
          height: area.height,
          overflow: 'hidden',
          opacity: SHEEN.opacity,
          filter: `sepia(1) saturate(${SHEEN.saturate}) hue-rotate(${hue}deg)`,
          maskImage: `url(${INK_TEXTURE.full})`,
          maskMode: 'luminance',
          maskSize: `${FRAME.width + 2 * INK_TEXTURE_MARGIN}px ${FRAME.height + 2 * INK_TEXTURE_MARGIN}px`,
          maskPosition: `${drift.x - INK_TEXTURE_MARGIN - area.x}px ${drift.y - INK_TEXTURE_MARGIN - area.y}px`,
        }}
      >
        {/* frame-sized and shifted back, so the marks keep their frame positions */}
        <div style={{ position: 'absolute', left: -area.x, top: -area.y, width: FRAME.width, height: FRAME.height }}>
          {children}
        </div>
      </div>
    </>
  );
};

/** Room around a sheened mark for its ticks and smear. */
const SHEEN_PAD = 30;
const PROGRESS_SHEEN: Area = {
  x: SCOPE_X - SHEEN_PAD,
  y: PROGRESS.y - SHEEN_PAD,
  width: PROGRESS.width + 2 * SHEEN_PAD,
  height: PROGRESS.height + 2 * SHEEN_PAD,
};
// the title block ends TITLE_LIFT_PX above the scope box's bottom edge and is two lines tall; it may run to the scope box
const TITLE_BOTTOM = SCOPE.y + SCOPE.height - TITLE_LIFT_PX;
const TITLE_SHEEN: Area = {
  x: PHOTO.x - SHEEN_PAD,
  y: TITLE_BOTTOM - ARTIST_PX * 1.2 - TITLE_PX - SHEEN_PAD,
  width: SCOPE_X - PHOTO.x,
  height: ARTIST_PX * 1.2 + TITLE_PX + 2 * SHEEN_PAD,
};

/** Print-poster layout: halftone photo in a ruled frame, registration crosshairs, and the scope as an ink diagram box. */
export const PosterVideo = ({
  tagLeft,
  tagRight,
  scopeLeft,
  scopeRight,
  artist,
  title,
  recId,
}: z.infer<typeof posterVideoSchema>) => (
  <AbsoluteFill style={{ backgroundColor: PAPER }}>
    <SmearFilter />
    <Img src={staticFile('backdrop.png')} style={{ position: 'absolute', inset: 0 }} />
    <AbsoluteFill style={{ backgroundImage: VIGNETTE }} />
    <Img
      src={staticFile('photo-halftone.png')}
      style={{
        position: 'absolute',
        left: PHOTO.x,
        top: PHOTO.y,
        width: PHOTO.width,
        height: PHOTO.height,
        filter: `brightness(${PHOTO_BRIGHTNESS})`,
      }}
    />
    <CornerTag corner="left" text={tagLeft} patch />
    <CornerTag corner="right" text={tagRight} patch />
    <InkLayer texture="full">
      {[PHOTO.y, PHOTO.y + PHOTO.height].flatMap((y) =>
        [PHOTO.x, PHOTO.x + PHOTO.width].map((x) => <Crosshair key={`${x},${y}`} x={x} y={y} />),
      )}
      <CornerTag corner="left" text={tagLeft} patch={false} />
      <CornerTag corner="right" text={tagRight} patch={false} />
      <Sheen area={PROGRESS_SHEEN}>
        <div style={{ position: 'absolute', left: SCOPE_X, top: PROGRESS.y, filter: SMEAR }}>
          <InkProgress width={PROGRESS.width} height={PROGRESS.height} />
        </div>
      </Sheen>
      <div style={{ position: 'absolute', left: SCOPE_X, top: SCOPE.y, filter: SMEAR }}>
        <InkScope width={SCOPE.width} height={SCOPE.height} />
      </div>
      <BoxCaption x={SCOPE_X} width={SCOPE.width} bottom={SCOPE.y + SCOPE.height} left={scopeLeft} right={scopeRight} />
      <div
        style={{
          ...label,
          position: 'absolute',
          left: PHOTO.x,
          top: SCOPE.y + SCOPE.height + CAPTION_GAP,
          lineHeight: 1,
        }}
      >
        {recId}
      </div>
    </InkLayer>
    <InkLayer texture="light">
      <Sheen area={TITLE_SHEEN}>
        <div
          style={{
            ...label,
            position: 'absolute',
            left: PHOTO.x,
            // at lineHeight 1 the caps sit on the bottom of the line box, so this is the title's baseline above the scope box's bottom edge
            bottom: FRAME.height - TITLE_BOTTOM,
            lineHeight: 1.2,
            color: TITLE_WHITE,
            fontWeight: 300,
            fontStyle: 'italic',
          }}
        >
          <div style={{ fontSize: ARTIST_PX, marginLeft: -ARTIST_NUDGE_PX }}>{artist}</div>
          <div style={{ fontSize: TITLE_PX, lineHeight: 1 }}>{title}</div>
        </div>
      </Sheen>
    </InkLayer>
    <Audio src={staticFile('audio.wav')} />
  </AbsoluteFill>
);
