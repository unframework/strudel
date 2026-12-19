import { getTheme } from '@strudel/draw';
import { rootPitchClass, refPitchClasses, harmonyAt, scaleCandidates, pitchClassNames } from '@strudel/tonal';

const KEY_COLUMNS = [1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13];
const isBlack = (pc) => [1, 3, 6, 8, 10].includes(pc);
const label = (pc) => pitchClassNames[pc].replace('b', '♭');
const DIM = 0.45;
const UNUSED = 0.2;

function keysHtml(used, sounding, { foreground, background }) {
  const keys = pitchClassNames.map((_, pc) => {
    const opacity = sounding.has(pc) ? 1 : used.has(pc) ? DIM : UNUSED;
    const look = !used.has(pc)
      ? `border:1px solid ${foreground};color:${foreground}`
      : isBlack(pc)
        ? `border:1.5px solid ${foreground};background:${background};color:${foreground};font-weight:bold`
        : `background:${foreground};color:${background};font-weight:bold`;
    const row = isBlack(pc) ? 1 : 2;
    return `<span style="grid-row:${row};grid-column:${KEY_COLUMNS[pc]}/span 2;opacity:${opacity};${look};width:19px;height:19px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-size:10px">${label(pc)}</span>`;
  });
  return `<div style="display:grid;grid-template-columns:repeat(15,11px);grid-template-rows:19px 19px;row-gap:3px;flex:none">${keys.join('')}</div>`;
}

function scaleHtml({ name, degrees, missing }, { foreground }) {
  const degreeSpans = degrees.map(
    ({ degree, sounding }) => `<span style="opacity:${sounding ? 1 : DIM}">${degree}</span>`,
  );
  const missingSpans = missing.map((pc) => `<span style="color:#e06c75">−${label(pc)}</span>`);
  return `<div style="display:flex;flex-direction:column;gap:6px;flex:none;color:${foreground}"><span>${name}</span><span style="display:flex;gap:6px">${[...degreeSpans, ...missingSpans].join('')}</span></div>`;
}

export function harmonyWidget(el, pat, id, { ref, root, cycles = 1 }) {
  const refPcs = ref === undefined ? undefined : refPitchClasses(ref);
  const rootPc = root === undefined ? refPcs?.[0] : rootPitchClass(root);
  el.style.cssText =
    'display:flex;gap:18px;align-items:center;overflow:hidden;white-space:nowrap;max-width:100%;font-size:11px;padding:6px 8px;margin-top:4px';
  let shown;
  return pat.draw(
    (_, time) => {
      const { used, sounding } = harmonyAt(pat, time, { ref: refPcs, cycles });
      const theme = getTheme();
      const html =
        keysHtml(used, sounding, theme) +
        scaleCandidates(used, sounding, rootPc)
          .map((scale) => scaleHtml(scale, theme))
          .join('');
      if (html !== shown) {
        el.innerHTML = html;
        shown = html;
      }
    },
    { id },
  );
}
