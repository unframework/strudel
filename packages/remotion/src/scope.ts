import { useEffect, useState } from 'react';
import { cancelRender, continueRender, delayRender, staticFile } from 'remotion';
import { z } from 'zod';

const scopeMetaSchema = z.object({
  fps: z.number().int().positive(),
  pointCount: z.number().int().positive(),
  frameCount: z.number().int().positive(),
});

export type ScopeMeta = z.infer<typeof scopeMetaSchema>;
/** `traces` holds one int16 trace per frame; `typicalPeak` (a high percentile of frame peaks) normalizes the drawing. */
export type Scope = ScopeMeta & { traces: Int16Array; typicalPeak: number };

const TYPICAL_PEAK_PERCENTILE = 0.9;

async function fetchScope(): Promise<Scope> {
  const meta = scopeMetaSchema.parse(await (await fetch(staticFile('scope.json'))).json());
  const traces = new Int16Array(await (await fetch(staticFile('scope.bin'))).arrayBuffer());
  if (traces.length !== meta.frameCount * meta.pointCount) {
    throw new Error(`scope.bin has ${traces.length} points, expected ${meta.frameCount * meta.pointCount}`);
  }
  const framePeaks = Array.from({ length: meta.frameCount }, (_, frame) =>
    traces
      .subarray(frame * meta.pointCount, (frame + 1) * meta.pointCount)
      .reduce((peak, point) => Math.max(peak, Math.abs(point)), 1),
  ).sort((a, b) => a - b);
  const typicalPeak = framePeaks[Math.floor((framePeaks.length - 1) * TYPICAL_PEAK_PERCENTILE)];
  return { ...meta, traces, typicalPeak };
}

export function traceAt(scope: Scope, frame: number): Int16Array {
  return scope.traces.subarray(frame * scope.pointCount, (frame + 1) * scope.pointCount);
}

export function useScope(): Scope | undefined {
  const [handle] = useState(() => delayRender('Loading scope'));
  const [scope, setScope] = useState<Scope>();

  useEffect(() => {
    (async () => {
      try {
        setScope(await fetchScope());
        continueRender(handle);
      } catch (error) {
        cancelRender(error);
      }
    })();
  }, [handle]);

  return scope;
}
