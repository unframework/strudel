import { describe, expect, it } from 'vitest';
import { ControlLog, alignStamp } from '../controls/log.mjs';
import { Deck } from '../controls/deck.mjs';
import { Surface, lightFor } from '../controls/surface.mjs';
import { deck } from '../controls/rig.mjs';
import { BIN, IN } from '../controls/index.mjs';
import { s } from '@strudel/core';

function createDeck(stored = {}) {
  const clock = { cycle: 0, now: () => clock.cycle };
  const storage = { values: stored, load: () => storage.values, save: (values) => (storage.values = values) };
  const sent = [];
  const output = {
    sendCC: (cc, value) => sent.push(['cc', cc, value]),
    sendNote: (note, velocity) => sent.push(['note', note, velocity]),
  };
  const deck = new Deck(storage, clock);
  return { deck, surface: new Surface(deck, clock, 1), clock, storage, sent, output };
}

describe('ControlLog', () => {
  it('aligns stamps up to the next boundary', () => {
    expect(alignStamp(3.2, 0)).toBe(3.2);
    expect(alignStamp(3.2, 0.5)).toBe(3.5);
    expect(alignStamp(3.2, 1)).toBe(4);
    expect(alignStamp(4, 1)).toBe(4);
  });

  it('reads the same history immediately or aligned', () => {
    const log = new ControlLog(0);
    log.record(3.2, 0.7);
    expect(log.valueAt(3.3, 0)).toBe(0.7);
    expect(log.valueAt(3.3, 0.5)).toBe(0);
    expect(log.valueAt(3.5, 0.5)).toBe(0.7);
    expect(log.valueAt(3.9, 1)).toBe(0);
    expect(log.valueAt(4, 1)).toBe(0.7);
  });

  it('collapses when stamps go backwards', () => {
    const log = new ControlLog(0);
    log.record(10.2, 1);
    log.record(0.1, 0.5);
    expect(log.valueAt(0, 1)).toBe(1);
    expect(log.valueAt(1, 1)).toBe(0.5);
  });

  it('prunes settled events into the base value', () => {
    const log = new ControlLog(0);
    log.record(1, 0.2);
    log.record(2, 0.4);
    log.record(3, 0.6);
    log.prune(2);
    expect(log.base).toBe(0.4);
    expect(log.events).toEqual([{ stamp: 3, value: 0.6 }]);
  });
});

describe('lightFor', () => {
  it('is steady when settled and pulses on the beat while pending', () => {
    expect(lightFor(true, false, 1.1)).toBe(true);
    expect(lightFor(false, false, 1.1)).toBe(false);
    expect(lightFor(true, true, 1.05)).toBe(true);
    expect(lightFor(true, true, 1.2)).toBe(false);
    expect(lightFor(true, false, null)).toBe(true);
  });
});

describe('Deck', () => {
  it('maps CC to 0-1 values', () => {
    const { deck, clock } = createDeck();
    const read = deck.reader('cc', 12, 0);
    clock.cycle = 1.2;
    deck.receive('cc', 12, 127);
    expect(read(1.25)).toBe(1);
    deck.receive('cc', 13, 0);
    expect(read(1.25)).toBe(1);
  });

  it('toggles a button on the next bar, and a second press before it cancels', () => {
    const { deck, clock } = createDeck();
    const read = deck.reader('note', 1, 1);
    clock.cycle = 2.3;
    deck.receive('noteon', 1, 127);
    deck.receive('noteoff', 1, 0);
    expect(read(2.9)).toBe(0);
    expect(read(3)).toBe(1);

    deck.receive('noteon', 1, 127);
    expect(read(3)).toBe(0);
  });

  it('lets readers with different alignments hear the same press', () => {
    const { deck, clock } = createDeck();
    const now = deck.reader('note', 1, 0);
    const nextBar = deck.reader('note', 1, 1);
    clock.cycle = 2.3;
    deck.receive('noteon', 1, 127);
    expect(now(2.4)).toBe(1);
    expect(nextBar(2.4)).toBe(0);
    expect(nextBar(3)).toBe(1);
  });

  it('follows every control without a reader', () => {
    const { deck } = createDeck();
    deck.receive('noteon', 36, 127);
    deck.receive('cc', 12, 127);
    expect(deck.value('note', 36)).toBe(1);
    expect(deck.value('cc', 12)).toBe(1);
    expect(deck.value('cc', 13)).toBe(0);
  });

  it('applies input immediately while the transport is stopped', () => {
    const { deck, clock } = createDeck();
    const read = deck.reader('note', 1, 1);
    clock.cycle = null;
    deck.receive('noteon', 1, 127);
    clock.cycle = 0.1;
    expect(read(0.1)).toBe(1);
  });

  it('settles pending changes when the transport restarts', () => {
    const { deck, clock } = createDeck();
    const read = deck.reader('note', 1, 1);
    clock.cycle = 7.5;
    deck.receive('noteon', 1, 127);
    clock.cycle = null;
    expect(read(0)).toBe(1);
    clock.cycle = 0;
    expect(read(0.5)).toBe(1);
  });

  it('restores and persists values, dropping unknown keys', () => {
    const { deck, clock, storage } = createDeck({ 'cc:12': 0.5, 'note:3': 1, 'radio:3,4': 1 });
    expect(deck.reader('cc', 12, 0)(0)).toBe(0.5);
    expect(deck.value('note', 3)).toBe(1);
    clock.cycle = 1;
    deck.receive('noteon', 3, 127);
    expect(storage.values).toEqual({ 'cc:12': 0.5, 'note:3': 0 });
  });

  it('declares the alignments read during a successful evaluation', () => {
    const { deck, clock } = createDeck();
    deck.beginEvaluation();
    deck.reader('note', 4, 4);
    deck.commitEvaluation();
    clock.cycle = 1.2;
    deck.receive('noteon', 4, 127);
    expect(deck.isPending('note', 4)).toBe(true);

    deck.beginEvaluation();
    deck.reader('note', 4, 0);
    expect(deck.isPending('note', 4)).toBe(true);
    deck.commitEvaluation();
    expect(deck.isPending('note', 4)).toBe(false);
  });

  it('keeps an evaluation-time boundary for readers made by a later evaluation', () => {
    const { deck, clock } = createDeck();
    deck.beginEvaluation();
    deck.reader('note', 4, 4);
    deck.commitEvaluation();
    clock.cycle = 1.2;
    deck.receive('noteon', 4, 127);

    deck.beginEvaluation();
    const read = deck.reader('note', 4, 4);
    deck.commitEvaluation();
    expect(read(3.9)).toBe(0);
    expect(read(4)).toBe(1);
    expect(deck.isPending('note', 4)).toBe(true);
  });

  it('keeps declared alignments while the transport is stopped', () => {
    const { deck, clock } = createDeck();
    deck.beginEvaluation();
    deck.reader('note', 4, 1);
    deck.commitEvaluation();
    clock.cycle = null;
    deck.receive('noteon', 4, 127);
    expect(deck.isPending('note', 4)).toBe(false);

    clock.cycle = 0.2;
    deck.receive('noteon', 4, 127);
    expect(deck.isPending('note', 4)).toBe(true);
  });

  it('ignores readers made outside an evaluation', () => {
    const { deck, clock } = createDeck();
    deck.reader('note', 4, 1);
    clock.cycle = 1.2;
    deck.receive('noteon', 4, 127);
    expect(deck.isPending('note', 4)).toBe(false);
  });
});

describe('Surface', () => {
  it('restores faders on attach and lights every toggle', () => {
    const { surface, sent, output } = createDeck({ 'cc:12': 1, 'note:3': 1, 'note:4': 0 });
    surface.attach(output);
    surface.refresh();
    expect(sent).toEqual([
      ['cc', 12, 127],
      ['note', 3, 127],
      ['note', 4, 0],
    ]);
    surface.detach();
  });

  it('pulses a light until its longest declared alignment hears the change', () => {
    const { deck, surface, clock, sent, output } = createDeck();
    deck.beginEvaluation();
    deck.reader('note', 4, 0);
    deck.reader('note', 4, 1);
    deck.commitEvaluation();
    clock.cycle = 1.05;
    surface.attach(output);
    deck.receive('noteon', 4, 127);
    surface.refresh();
    expect(sent).toEqual([['note', 4, 127]]);

    sent.length = 0;
    clock.cycle = 1.2;
    surface.refresh();
    expect(sent).toEqual([['note', 4, 0]]);

    sent.length = 0;
    clock.cycle = 2.2;
    surface.refresh();
    expect(sent).toEqual([['note', 4, 127]]);
    surface.detach();
  });

  it('repaints a light the hardware darkened on release', () => {
    const { deck, surface, sent, output } = createDeck({ 'note:4': 1 });
    surface.attach(output);
    surface.refresh();
    deck.receive('noteoff', 4, 0);
    surface.receive('noteoff', 4);
    surface.refresh();
    expect(sent).toEqual([
      ['note', 4, 127],
      ['note', 4, 127],
    ]);
    surface.detach();
  });
});

describe('IN and BIN', () => {
  it('rereads the knob on triggered haps for aftertouch', () => {
    deck.receive('cc', 12, 0);
    const [hap] = s('bd').lpf(IN(12).range(100, 1100)).queryArc(0, 1);
    deck.receive('cc', 12, 127);
    expect(hap.value.cutoff).toBe(100);
    expect(hap.live.read()).toEqual({ s: 'bd', cutoff: 1100 });
  });

  it('rereads the toggle on triggered haps for aftertouch', () => {
    const [hap] = s('bd').gain(BIN(36)).queryArc(0, 1);
    deck.receive('noteon', 36, 127);
    expect(hap.live.read().gain).toBe(1 - hap.value.gain);
  });
});
