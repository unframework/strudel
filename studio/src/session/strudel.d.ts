declare module '@strudel/core' {
  export interface Hap {
    whole?: object;
    duration: { valueOf(): number };
    context: { locations?: { start: number; end: number }[] };
    value?: { color?: string; markcss?: string };
  }

  export interface Pattern {
    readonly _Pattern: true;
  }

  export function evalScope(...modules: unknown[]): Promise<unknown[]>;
  export function repl(options: {
    onSchedule: (hap: Hap, time: number, cps: number) => void;
    editPattern: (pattern: Pattern) => Pattern;
    getTime: () => number;
    transpiler: unknown;
    injectSites?: boolean;
  }): {
    evaluate(code: string, autostart: boolean): Promise<Pattern | undefined>;
    start(): Promise<void>;
    stop(): void;
    state: {
      miniLocations: [number, number][];
      mounts: { from: number; to: number; model: { type: string } }[];
      evalError?: unknown;
    };
    scheduler: {
      started: boolean;
      pattern?: Pattern;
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
