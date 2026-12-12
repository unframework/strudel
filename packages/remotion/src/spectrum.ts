import { useEffect, useState } from 'react';
import { cancelRender, continueRender, delayRender, staticFile } from 'remotion';
import { z } from 'zod';

const spectrumMetaSchema = z.object({
  fps: z.number().int().positive(),
  bandCount: z.number().int().positive(),
  frameCount: z.number().int().positive(),
  minHz: z.number().positive(),
  maxHz: z.number().positive(),
});

export type SpectrumMeta = z.infer<typeof spectrumMetaSchema>;
export type Spectrum = SpectrumMeta & { levels: Uint8Array };

export async function fetchSpectrumMeta(): Promise<SpectrumMeta> {
  const response = await fetch(staticFile('spectrum.json'));
  return spectrumMetaSchema.parse(await response.json());
}

async function fetchSpectrum(): Promise<Spectrum> {
  const meta = await fetchSpectrumMeta();
  const response = await fetch(staticFile('spectrum.bin'));
  const levels = new Uint8Array(await response.arrayBuffer());
  if (levels.length !== meta.frameCount * meta.bandCount) {
    throw new Error(`spectrum.bin has ${levels.length} bytes, expected ${meta.frameCount * meta.bandCount}`);
  }
  return { ...meta, levels };
}

export function levelsAt(spectrum: Spectrum, frame: number): Uint8Array {
  return spectrum.levels.subarray(frame * spectrum.bandCount, (frame + 1) * spectrum.bandCount);
}

export function useSpectrum(): Spectrum | undefined {
  const [handle] = useState(() => delayRender('Loading spectrum'));
  const [spectrum, setSpectrum] = useState<Spectrum>();

  useEffect(() => {
    (async () => {
      try {
        setSpectrum(await fetchSpectrum());
        continueRender(handle);
      } catch (error) {
        cancelRender(error);
      }
    })();
  }, [handle]);

  return spectrum;
}
