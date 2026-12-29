declare module '@strudel/core' {
  import type { ReplState } from './session.ts';

  export interface Hap {
    whole?: { begin: { valueOf(): number } };
    context: { locations?: { start: number; end: number }[] };
    value?: { color?: string; markcss?: string };
    isActive(time: number): boolean;
  }

  export interface Pattern {
    queryArc(begin: number, end: number): Hap[];
  }

  export function evalScope(...modules: unknown[]): Promise<unknown[]>;
  export function repl(options: {
    onSchedule: (hap: unknown, time: number, cps: number) => void;
    getTime: () => number;
    transpiler: unknown;
    onUpdateState: (state: ReplState) => void;
  }): {
    evaluate(code: string, autostart: boolean): Promise<Pattern | undefined>;
    start(): Promise<void>;
    stop(): void;
    state: { miniLocations: [number, number][] };
    scheduler: {
      started: boolean;
      pattern?: Pattern;
      now(): number;
      setClockSource(source: object): void;
      wake(): void;
    };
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
  export function getMasterAnalyser(): AnalyserNode;
  export function getMasterAnalyserData(): Float32Array;
}

declare module '@strudel/linectrl';
declare module '@strudel/mini';
declare module '@strudel/tonal';
