import { describe, it, expect } from 'vitest';
import { note, s } from '@strudel/core';
import { mini } from '../../mini/mini.mjs';
import { rootPitchClass, refPitchClasses, eventMidi, sampleShift, harmonyAt, scaleCandidates } from '../harmony.mjs';

describe('refPitchClasses', () => {
  it('reads a chord symbol root first', () => {
    expect(refPitchClasses('Dm')).toEqual([2, 5, 9]);
  });
  it('reads a single note with octave as a note, not a chord', () => {
    expect(refPitchClasses('d4')).toEqual([2]);
  });
  it('reads a note list', () => {
    expect(refPitchClasses('d4 f a')).toEqual([2, 5, 9]);
  });
  it('reads a mini-notation pattern', () => {
    expect(refPitchClasses(mini('d4 f4 a4'))).toEqual([2, 5, 9]);
    expect(refPitchClasses(mini('Dm'))).toEqual([2, 5, 9]);
  });
  it('rejects nonsense', () => {
    expect(() => refPitchClasses('Xyz')).toThrow();
  });
});

describe('rootPitchClass', () => {
  it('reads a note name with or without octave', () => {
    expect(rootPitchClass('D')).toBe(2);
    expect(rootPitchClass('eb4')).toBe(3);
  });
  it('reads a mini-notation pattern', () => {
    expect(rootPitchClass(mini('D'))).toBe(2);
  });
  it('rejects a chord symbol', () => {
    expect(() => rootPitchClass('Dm')).toThrow();
  });
});

describe('eventMidi', () => {
  it('reads bare values as notes', () => {
    expect(eventMidi('e4')).toBe(64);
    expect(eventMidi(67)).toBe(67);
  });
  it('reads freq ahead of note', () => {
    expect(eventMidi({ freq: 440 })).toBe(69);
    expect(eventMidi({ freq: 220, note: 'c4' })).toBe(57);
  });
  it('is undefined without a pitch', () => {
    expect(eventMidi({ s: 'bd' })).toBeUndefined();
  });
});

describe('sampleShift', () => {
  it('plays c4 untransposed like SuperDirt', () => {
    expect(sampleShift({ note: 'c4' })).toBe(0);
    expect(sampleShift({ s: 'pad' })).toBe(0);
  });
  it('defaults note names to octave 3', () => {
    expect(sampleShift({ note: 'f' })).toBe(-7);
  });
  it('reads numeric notes as midinotes', () => {
    expect(sampleShift({ note: 65 })).toBe(5);
  });
  it('adds speed as a pitch ratio', () => {
    expect(sampleShift({ note: 'c4', speed: 2 })).toBe(12);
    expect(sampleShift({ note: 'c4', speed: -0.5 })).toBe(-12);
  });
  it('reads freq, rounded to the nearest semitone', () => {
    expect(sampleShift({ freq: 445 })).toBe(9);
  });
});

describe('harmonyAt', () => {
  const dm = refPitchClasses('Dm');
  it('collects the window and the event sounding at time', () => {
    const pat = note(mini('<c4 f4 g4 bb3>')).s('pad');
    const { used, sounding } = harmonyAt(pat, 1.5, { ref: dm, cycles: 2 });
    expect([...used].sort((a, b) => a - b)).toEqual([2, 5, 7, 9, 10]);
    expect([...sounding].sort((a, b) => a - b)).toEqual([2, 7, 10]);
  });
  it('aligns the window to multiples of cycles', () => {
    const pat = note(mini('<c4 f4 g4 bb3>')).s('pad');
    const { used } = harmonyAt(pat, 2.5, { ref: dm, cycles: 2 });
    expect([...used].sort((a, b) => a - b)).toEqual([0, 3, 4, 7, 9]);
  });
  it('treats a pattern without note as untransposed', () => {
    const { used } = harmonyAt(s('pad'), 0, { ref: dm, cycles: 1 });
    expect([...used].sort((a, b) => a - b)).toEqual([2, 5, 9]);
  });
  it('without a ref, reads each event as its own pitch and skips unpitched ones', () => {
    const pat = mini('d4 f4 a4').stack(s('bd'), note(mini('<c4>')).freq(392));
    const { used } = harmonyAt(pat, 0, { cycles: 1 });
    expect([...used].sort((a, b) => a - b)).toEqual([2, 5, 7, 9]);
  });
});

describe('scaleCandidates', () => {
  it('lists full fits on the root first, with zero-based degrees', () => {
    const [first] = scaleCandidates(new Set([2, 5, 7, 9, 10]), new Set([2, 7, 10]), 2);
    expect(first).toEqual({
      name: 'D:minor',
      degrees: [
        { degree: 0, sounding: true },
        { degree: 2, sounding: false },
        { degree: 3, sounding: true },
        { degree: 4, sounding: false },
        { degree: 5, sounding: true },
      ],
      missing: [],
    });
  });
  it('writes multi-word scale types in colon notation', () => {
    const names = scaleCandidates(new Set([2, 5, 9]), new Set(), 2).map((c) => c.name);
    expect(names).toContain('D:harmonic:minor');
  });
  it('ranks near misses after full fits and names the missing pitch classes', () => {
    const candidates = scaleCandidates(new Set([0, 2, 3, 4, 5, 7, 9, 10]), new Set(), 2);
    expect(candidates[0].missing).toEqual([]);
    expect(candidates.find((c) => c.name === 'D:minor').missing).toEqual([3]);
  });
  it('is empty when nothing plays', () => {
    expect(scaleCandidates(new Set(), new Set(), 2)).toEqual([]);
  });
});
