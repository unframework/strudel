import { getTime, Pattern, registerSiteFunctions, withMount } from '@strudel/core';
import { harmonyAt, refPitchClasses, rootPitchClass, scaleCandidates } from './harmony.mjs';

// not exported from the index: importing this replaces the harmony widget of @strudel/codemirror
registerSiteFunctions('_harmony');

const isSameSet = (a, b) => a.size === b.size && [...a].every((item) => b.has(item));

function harmonyReader(pattern, { ref, root, cycles = 1 }) {
  const refPcs = ref === undefined ? undefined : refPitchClasses(ref);
  const rootPc = root === undefined ? refPcs?.[0] : rootPitchClass(root);
  let last = null;
  return () => {
    const { used, sounding } = harmonyAt(pattern, getTime(), { ref: refPcs, cycles });
    if (last === null || !isSameSet(used, last.used) || !isSameSet(sounding, last.sounding)) {
      last = { used, sounding, scales: scaleCandidates(used, sounding, rootPc) };
    }
    return last;
  };
}

Pattern.prototype._harmony = function (options = {}) {
  const read = harmonyReader(this, options);
  return withMount(new Pattern(this.query, this._steps), () => ({ type: 'harmony', read }));
};
