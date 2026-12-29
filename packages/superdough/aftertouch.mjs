import { getAudioContext } from './audioContext.mjs';
import { applyGainCurve, getDefaultValue } from './superdough.mjs';
import { nanFallback } from './util.mjs';

const smoothing = 0.01;

const audioParam = (node, names) =>
  names.map((name) => node[name] ?? node.parameters?.get(name)).find((p) => p instanceof AudioParam);

const target = (nodes = [], names, value) => ({ params: nodes.map((node) => audioParam(node, names)), value });

const gain = (value, nodes) =>
  target(
    nodes.gain,
    ['gain'],
    applyGainCurve(nanFallback(value.gain ?? getDefaultValue('gain'), 1)) *
      applyGainCurve(value.velocity ?? getDefaultValue('velocity')),
  );

const filter = (node, control, names, envelope) => (value, nodes) =>
  envelope.some((key) => value[key] !== undefined) ? undefined : target(nodes[node], names, value[control]);

const lpEnvelope = ['lpattack', 'lpdecay', 'lpsustain', 'lprelease', 'lpenv'];
const hpEnvelope = ['hpattack', 'hpdecay', 'hpsustain', 'hprelease', 'hpenv'];

const retouchers = {
  gain,
  velocity: gain,
  postgain: (value, nodes) => target(nodes.post, ['gain'], applyGainCurve(value.postgain)),
  cutoff: filter('lpf', 'cutoff', ['frequency'], lpEnvelope),
  resonance: filter('lpf', 'resonance', ['Q', 'q'], []),
  hcutoff: filter('hpf', 'hcutoff', ['frequency'], hpEnvelope),
  hresonance: filter('hpf', 'hresonance', ['Q', 'q'], []),
};

class Touch {
  constructor(value, until) {
    this.value = { ...value };
    this.until = until;
    this.nodes = undefined;
    this.pending = new Set();
  }

  update(changes) {
    Object.assign(this.value, changes);
    Object.keys(changes).forEach((control) => this.pending.add(control));
    this.nodes && this.flush();
  }

  attach(nodes) {
    this.nodes = nodes;
    this.flush();
  }

  flush() {
    const now = getAudioContext().currentTime;
    for (const control of this.pending) {
      const { params, value } = retouchers[control]?.(this.value, this.nodes) ?? { params: [] };
      params.forEach((param) => param?.setTargetAtTime(value, now, smoothing));
    }
    this.pending.clear();
  }
}

const untouchable = { attach() {} };
const touches = new Map();

const sweep = () => {
  const now = getAudioContext().currentTime;
  touches.forEach((touch, touchid) => now > touch.until && touches.delete(touchid));
};

export const openTouch = (value, until) => {
  if (value.touchid === undefined) {
    return untouchable;
  }
  sweep();
  const touch = new Touch(value, until);
  touches.set(value.touchid, touch);
  return touch;
};

export const aftertouch = (touchid, changes) => {
  sweep();
  touches.get(touchid)?.update(changes);
};
