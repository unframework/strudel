import { describe, expect, it, vi } from 'vitest';
import { repl } from '../repl.mjs';

function createRepl() {
  const signals = [];
  const { evaluate } = repl({
    getTime: () => 0,
    setInterval,
    clearInterval,
    beforeEval: ({ signal }) => signals.push(signal),
    onEvalError: () => {},
  });
  return { evaluate, signals };
}

describe('repl evaluation signal', () => {
  it('ends the previous evaluation when a later one succeeds', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { evaluate, signals } = createRepl();
    await evaluate('1', false);
    expect(signals[0].aborted).toBe(false);

    await evaluate('null.x', false);
    expect(signals[0].aborted).toBe(false);
    expect(signals[1].aborted).toBe(true);

    await evaluate('2', false);
    expect(signals[0].aborted).toBe(true);
    expect(signals[2].aborted).toBe(false);
  });
});
