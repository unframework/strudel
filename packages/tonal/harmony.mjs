import { Chord, Note, Scale } from '@tonaljs/tonal';
import { freqToMidi, isNote, isPattern, noteToMidi, parseNumeral } from '@strudel/core';

export const pitchClassNames = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

const SAMPLE_ROOT = noteToMidi('c4');
const MAX_MISSING = 2;
const CANDIDATE_COUNT = 12;
const SCALE_TYPES = [
  'major',
  'minor',
  'dorian',
  'phrygian',
  'lydian',
  'mixolydian',
  'locrian',
  'harmonic minor',
  'melodic minor',
  'major pentatonic',
  'minor pentatonic',
  'bebop',
  'bebop minor',
];

const scales = pitchClassNames.flatMap((tonic) =>
  SCALE_TYPES.map((type) => ({
    name: `${tonic}:${type.replaceAll(' ', ':')}`,
    tonic: Note.chroma(tonic),
    pitchClasses: Scale.get(`${tonic} ${type}`).notes.map(Note.chroma),
  })),
);

const pitchClass = (midi) => ((midi % 12) + 12) % 12;

export function refPitchClasses(ref) {
  const tokens = isPattern(ref) ? ref.firstCycleValues.map(String) : ref.trim().split(/\s+/);
  if (tokens.length > 1 || /\d$/.test(tokens[0])) {
    return tokens.map((token) => pitchClass(noteToMidi(token)));
  }
  const chord = Chord.get(tokens[0]);
  if (chord.empty) {
    throw new Error(`harmony: "${ref}" is neither a chord symbol nor a list of notes`);
  }
  return chord.notes.map(Note.chroma);
}

export function rootPitchClass(root) {
  const pc = Note.chroma(isPattern(root) ? String(root.firstCycleValues[0]) : root);
  if (Number.isNaN(pc)) {
    throw new Error(`harmony: root "${root}" is not a note`);
  }
  return pc;
}

const valueObject = (value) => (typeof value === 'object' ? value : { note: value });

// freq wins over note, as in superdough and SuperDirt; undefined when the event carries no pitch
export function eventMidi(value) {
  const { freq, note, octave = 3 } = valueObject(value);
  if (freq !== undefined) {
    return freqToMidi(freq);
  }
  if (note === undefined) {
    return undefined;
  }
  return isNote(note) ? noteToMidi(note, octave) : parseNumeral(note);
}

export function sampleShift(value) {
  const { speed = 1 } = valueObject(value);
  const midinote = eventMidi(value) ?? SAMPLE_ROOT;
  return Math.round(midinote - SAMPLE_ROOT + 12 * Math.log2(Math.abs(speed)));
}

// without a ref, each event is its own pitch: a c4 sample of a single note, skipping unpitched events
export function harmonyAt(pat, time, { ref, cycles }) {
  const begin = Math.floor(time / cycles) * cycles;
  const haps = pat
    .queryArc(begin, begin + cycles)
    .filter((hap) => hap.hasOnset() && (ref || eventMidi(hap.value) !== undefined));
  const used = new Set();
  const sounding = new Set();
  haps.forEach((hap) => {
    const isSounding = hap.whole.begin <= time && time < hap.whole.end;
    const shift = sampleShift(hap.value);
    (ref ?? [0]).forEach((pc) => {
      used.add(pitchClass(pc + shift));
      isSounding && sounding.add(pitchClass(pc + shift));
    });
  });
  return { used, sounding };
}

export function scaleCandidates(used, sounding, root) {
  if (used.size === 0) {
    return [];
  }
  return scales
    .map(({ name, tonic, pitchClasses }) => ({
      name,
      degrees: pitchClasses.flatMap((pc, degree) => (used.has(pc) ? [{ degree, sounding: sounding.has(pc) }] : [])),
      missing: [...used].filter((pc) => !pitchClasses.includes(pc)).sort((a, b) => a - b),
      offRoot: tonic !== root,
      extra: pitchClasses.filter((pc) => !used.has(pc)).length,
      offHeptatonic: pitchClasses.length !== 7,
    }))
    .filter(({ missing }) => missing.length <= MAX_MISSING)
    .sort(
      (a, b) =>
        a.missing.length - b.missing.length ||
        a.offRoot - b.offRoot ||
        a.extra - b.extra ||
        a.offHeptatonic - b.offHeptatonic,
    )
    .slice(0, CANDIDATE_COUNT)
    .map(({ name, degrees, missing }) => ({ name, degrees, missing }));
}
