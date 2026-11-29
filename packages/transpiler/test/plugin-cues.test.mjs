import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cueRun } from '@strudel/core';
import { transpiler } from '../index.mjs';

const options = { wrapAsync: false, addReturn: false, simpleLocs: true };

const applyMints = (code, mints) =>
  [...mints]
    .sort((a, b) => b.at - a.at)
    .reduce((text, { at, insert }) => text.slice(0, at) + insert + text.slice(at), code);

describe('cue plugin', () => {
  beforeEach(() => (cueRun.isMinting = true));
  afterEach(() => (cueRun.isMinting = false));

  it('appends an id to calls, keeping the arguments already written', () => {
    const code = 'enter(4, 4)\nexit2()';
    const { output, cueMints } = transpiler(code, options);
    const [first, second] = cueMints.map((mint) => mint.id);

    expect(applyMints(code, cueMints)).toBe(`enter(4, 4,'${first}')\nexit2('${second}')`);
    expect(output).toBe(`enter(4, 4, '${first}');\nexit2('${second}');`);
  });

  it('turns bare references into calls', () => {
    const code = 'x.lpf(enter.rangex(800, 2000)).mul(gain(exit4.late(2)))';
    const { output, cueMints } = transpiler(code, options);
    const [first, second] = cueMints.map((mint) => mint.id);

    expect(applyMints(code, cueMints)).toBe(
      `x.lpf(enter('${first}').rangex(800, 2000)).mul(gain(exit4('${second}').late(2)))`,
    );
    expect(output).toBe(`x.lpf(enter('${first}').rangex(800, 2000)).mul(gain(exit4('${second}').late(2)));`);
  });

  it('leaves calls with an id alone', () => {
    const code = "enter('#abcd');\nexit(2, 1, '#abce');";
    const { output, cueMints } = transpiler(code, options);
    expect(cueMints).toBeUndefined();
    expect(output).toBe(code);
  });

  it('leaves properties, keys and names the code declares alone', () => {
    const code = 'x.enter;\n({ exit: 1 });\nconst enter2 = exit4 => exit4;\nenter2(1);';
    const { output, cueMints } = transpiler(code, options);
    expect(cueMints).toBeUndefined();
    expect(output).toBe(code);
  });

  it('offsets insertion points for block-based evaluation', () => {
    const { cueMints } = transpiler('enter(2)\nexit', { ...options, blockBased: true, range: [100, 113] });
    expect(cueMints.map((mint) => mint.at)).toEqual([107, 113]);
  });

  it('still turns bare references into calls without an editor to write the id', () => {
    cueRun.isMinting = false;
    const { output, cueMints } = transpiler('enter(2);\nexit4.late(2)', options);
    expect(cueMints).toBeUndefined();
    expect(output).toBe('enter(2);\nexit4().late(2);');
  });
});
