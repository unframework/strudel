import { useEffect, useState } from 'react';
import { cancelRender, continueRender, delayRender, staticFile } from 'remotion';
import { z } from 'zod';

const waveformMetaSchema = z.object({
  columnsPerSecond: z.number().positive(),
  columnCount: z.number().int().positive(),
});

export type WaveformMeta = z.infer<typeof waveformMetaSchema>;
/** `columns` holds interleaved [peak, rms] uint8 pairs; `loudestPeak` normalizes the drawing. */
export type Waveform = WaveformMeta & { columns: Uint8Array; loudestPeak: number };

async function fetchWaveform(): Promise<Waveform> {
  const meta = waveformMetaSchema.parse(await (await fetch(staticFile('waveform.json'))).json());
  const columns = new Uint8Array(await (await fetch(staticFile('waveform.bin'))).arrayBuffer());
  if (columns.length !== meta.columnCount * 2) {
    throw new Error(`waveform.bin has ${columns.length} bytes, expected ${meta.columnCount * 2}`);
  }
  let loudestPeak = 1;
  for (let i = 0; i < columns.length; i += 2) loudestPeak = Math.max(loudestPeak, columns[i]);
  return { ...meta, columns, loudestPeak };
}

export function useWaveform(): Waveform | undefined {
  const [handle] = useState(() => delayRender('Loading waveform'));
  const [waveform, setWaveform] = useState<Waveform>();

  useEffect(() => {
    (async () => {
      try {
        setWaveform(await fetchWaveform());
        continueRender(handle);
      } catch (error) {
        cancelRender(error);
      }
    })();
  }, [handle]);

  return waveform;
}
