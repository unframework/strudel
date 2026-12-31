declare module '@strudel/core' {
  export interface Hap {
    whole?: object;
    duration: { valueOf(): number };
    context: { locations?: { start: number; end: number }[] };
    value?: { color?: string; markcss?: string };
    hasOnset(): boolean;
  }

  export interface Pattern {
    readonly _Pattern: true;
  }

  export function evalScope(...modules: unknown[]): Promise<unknown[]>;
  export function ref(accessor: () => unknown): Pattern;
  export function refsChanged(): void;
  export function registerSiteFunctions(...names: string[]): void;
  export function withMount<T extends object>(value: T, mount: (signal: AbortSignal) => { type: string }): T;
  export class SiteMounts {
    constructor(signal: AbortSignal);
    mounts: { from: number; to: number; model: { type: string } }[];
    site<T>(from: number, to: number, value: T): T;
  }
  export function repl(options: {
    onSchedule: (hap: Hap, time: number, cps: number) => void;
    onScheduled?: (hap: Hap, time: number, cps: number) => void;
    editPattern: (pattern: Pattern) => Pattern;
    getTime: () => number;
    setInterval?: (callback: () => void, delay: number) => number;
    clearInterval?: (id: number) => void;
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

declare module '@strudel/core/slider.mjs' {
  export interface SliderMount {
    type: 'slider';
    min: number;
    max: number;
    step?: number;
    get(): number;
    set(value: number): void;
  }
}

declare module '@strudel/draw/inline-plot.mjs' {
  export interface PlotMount {
    type: 'plot';
    width: number;
    height: number;
    draw(ctx: CanvasRenderingContext2D, theme: { color: string; playheadColor: string }): void;
  }
}

declare module '@strudel/tonal/inline-harmony.mjs' {
  export interface Harmony {
    used: Set<number>;
    sounding: Set<number>;
    scales: { name: string; degrees: { degree: number; sounding: boolean }[]; missing: number[] }[];
  }

  export interface HarmonyMount {
    type: 'harmony';
    read(): Harmony;
  }
}

declare module '@strudel/transpiler' {
  export function transpiler(code: string, options?: object): { output: string };
  export function mintCueIds(code: string): { code: string; inserts: { at: number; text: string }[] };
}

declare module '@strudel/codemirror/cues.mjs' {
  import type { Extension } from '@codemirror/state';

  export const cuePlugin: Extension;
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

declare module '@strudel/dirt-patches';
declare module '@strudel/linectrl';

declare module '@strudel/linectrl/controls/editor.mjs' {
  import type { Extension } from '@codemirror/state';

  export function createControl(options: {
    kind: 'cc' | 'note';
    num: number | null;
    align?: number | null;
    onLearn: (num: number, dom: HTMLElement) => void;
  }): HTMLElement;
  export const controlWidgetSupport: Extension;
}

declare module '@strudel/linectrl/controls/rig.mjs' {
  export type ControllerStatus =
    | { phase: 'idle' }
    | { phase: 'waiting' | 'connected'; device: string }
    | { phase: 'unavailable'; device: string; error: string };

  export interface ControllerMessage {
    seq: number;
    type: 'cc' | 'noteon' | 'noteoff';
    channel: number;
    num: number;
    value: number;
  }

  export const controller: {
    getStatus(): ControllerStatus;
    subscribe(listener: () => void): () => void;
    getRecentMessages(): ControllerMessage[];
    subscribeMessages(listener: () => void): () => void;
    setDevice(device: string): Promise<void>;
    resync(): void;
  };
}

declare module '@strudel/midi' {
  export function getMidiInputNames(): Promise<string[]>;
}
declare module '@strudel/mini';
declare module '@strudel/osc' {
  export const DEFAULT_OSC_URL: string;
  export function setOscUrl(url: string): void;
}
declare module '@strudel/tonal' {
  export const pitchClassNames: string[];
}
