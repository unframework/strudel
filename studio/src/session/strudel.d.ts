declare module '@strudel/core' {
  import type { ReplState } from './session.ts';

  export const silence: unknown;
  export function evalScope(...modules: unknown[]): Promise<unknown[]>;
  export function repl(options: {
    onSchedule: (hap: unknown, time: number, cps: number) => void;
    getTime: () => number;
    transpiler: unknown;
    onUpdateState: (state: ReplState) => void;
  }): {
    evaluate(code: string): Promise<unknown>;
    setPattern(pattern: unknown, autostart: boolean): Promise<unknown>;
    scheduler: { setClockSource(source: object): void; wake(): void };
  };
}

declare module '@strudel/transpiler' {
  export const transpiler: unknown;
}

declare module '@strudel/webaudio' {
  export function webaudioOutput(hap: unknown, time: number, cps: number): void;
  export function setAudioContext(context: AudioContext): AudioContext;
  export function initAudio(): Promise<void>;
  export function registerSynthSounds(): Promise<void>;
  export function registerZZFXSounds(): Promise<void>;
  export function samples(url: string): Promise<void>;
  export function aliasBank(url: string): Promise<void>;
}

declare module '@strudel/mini';
declare module '@strudel/tonal';
