import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Hap, TimeSpan } from '@strudel/core';
import { decayToDirtSize, oscAftertouch, parseControlsFromHap } from '../osc.mjs';

let sent;

class FakeWebSocket {
  constructor() {
    this.listeners = {};
    queueMicrotask(() => this.listeners.open?.());
  }
  addEventListener(type, listener) {
    this.listeners[type] = listener;
  }
  send(data) {
    sent.push(JSON.parse(data));
  }
}

const touchKeyOf = (touchid) =>
  parseControlsFromHap(new Hap(new TimeSpan(0, 1), new TimeSpan(0, 1), { s: 'saw', touchid }), 1).touchid;

beforeAll(() => {
  vi.stubGlobal('WebSocket', FakeWebSocket);
  vi.useFakeTimers({ toFake: ['setTimeout', 'performance'] });
});

afterAll(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

beforeEach(() => {
  sent = [];
});

afterEach(async () => {
  await vi.advanceTimersByTimeAsync(1000);
});

describe('oscAftertouch', () => {
  it('addresses touches by the same session-scoped key as the played event', async () => {
    oscAftertouch(3, { cutoff: 800 });
    await vi.advanceTimersByTimeAsync(0);
    expect(sent).toEqual([{ address: '/dirt/touch', args: [touchKeyOf(3), 'cutoff', 800] }]);
    expect(touchKeyOf(3)).toMatch(/^\w+:3$/);
  });

  it('coalesces changes within an interval, latest values winning', async () => {
    oscAftertouch(0, { cutoff: 100 });
    await vi.advanceTimersByTimeAsync(0);
    oscAftertouch(0, { cutoff: 200, gain: 0.5 });
    oscAftertouch(0, { cutoff: 300 });
    oscAftertouch(1, { gain: 1 });
    await vi.advanceTimersByTimeAsync(10);
    expect(sent.length).toBe(1);

    await vi.advanceTimersByTimeAsync(10);
    expect(sent.slice(1).map(({ args }) => args.slice(1))).toEqual([
      ['cutoff', 300, 'gain', 0.5],
      ['gain', 1],
    ]);
  });

  it('converts room size and notes like played events do', async () => {
    oscAftertouch(0, { roomsize: 4, note: 'a3' });
    await vi.advanceTimersByTimeAsync(0);
    expect(sent[0].args.slice(1)).toEqual(['roomsize', 4, 'note', 'a3', 'midinote', 57, 'size', decayToDirtSize(4)]);
  });

  it('skips controls OSC cannot encode', async () => {
    oscAftertouch(0, { cutoff: NaN, s: undefined });
    await vi.advanceTimersByTimeAsync(0);
    expect(sent).toEqual([]);
  });
});
