import { pitchClassNames } from '@strudel/tonal';
import type { Harmony, HarmonyMount } from '@strudel/tonal/inline-harmony.mjs';
import clsx from 'clsx';
import { useState } from 'react';
import { useFrameLoop } from '../helpers/useFrameLoop.ts';
import { useSnapshot } from '../helpers/useSnapshot.ts';
import { SimpleSiteWidget } from './simpleSiteWidget.ts';

// half-key columns of a piano octave, from C
const keyColumns = [1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13];
const blackKeys = new Set([1, 3, 6, 8, 10]);
const keyLabels = pitchClassNames.map((name) => name.replace('b', '♭'));

export class HarmonySiteWidget extends SimpleSiteWidget<HarmonyMount> {
  static readonly position = 'below';
  readonly node = (<HarmonyListView widget={this} />);
  readonly mounts = this.site.mounts;
}

function HarmonyListView({ widget }: { widget: HarmonySiteWidget }) {
  const { isStale } = useSnapshot(widget);
  return (
    // the margin takes back the row of the editor's spacer after the widget
    <div className="mb-[-1lh]">
      {widget.mounts.map((mount, i) => (
        <HarmonyView key={i} mount={mount} isStale={isStale} />
      ))}
    </div>
  );
}

function HarmonyView({ mount, isStale }: { mount: HarmonyMount; isStale: boolean }) {
  const [harmony, setHarmony] = useState(mount.read);
  useFrameLoop(() => setHarmony(mount.read()));

  return (
    <div
      role="group"
      aria-label="harmony"
      className={clsx(
        'flex items-center gap-4.5 overflow-hidden px-2 py-1.5 text-[11px] whitespace-nowrap',
        isStale && 'opacity-40',
      )}
    >
      <PianoView {...harmony} />
      {harmony.scales.map((scale) => (
        <ScaleItem key={scale.name} {...scale} />
      ))}
    </div>
  );
}

function PianoView({ used, sounding }: Harmony) {
  return (
    <div className="grid flex-none grid-cols-[repeat(15,11px)] grid-rows-[19px_19px] gap-y-[3px]">
      {keyLabels.map((label, pc) => {
        const isBlack = blackKeys.has(pc);
        const isUsed = used.has(pc);
        return (
          <span
            key={pc}
            className={clsx(
              'flex size-[19px] items-center justify-center border border-base-content text-[10px]',
              isUsed && 'font-bold',
              isUsed && !isBlack && 'bg-base-content text-base-100',
              sounding.has(pc) ? 'opacity-100' : isUsed ? 'opacity-45' : 'opacity-20',
            )}
            style={{ gridRow: isBlack ? 1 : 2, gridColumn: `${keyColumns[pc]} / span 2` }}
          >
            {label}
          </span>
        );
      })}
    </div>
  );
}

function ScaleItem({ name, degrees, missing }: Harmony['scales'][number]) {
  return (
    <div className="flex flex-none flex-col gap-1.5 leading-tight">
      <span>{name}</span>
      <span className="flex gap-1.5">
        {degrees.map(({ degree, sounding }) => (
          <span key={degree} className={clsx(!sounding && 'opacity-45')}>
            {degree}
          </span>
        ))}
        {missing.map((pc) => (
          <span key={keyLabels[pc]} className="text-error">
            −{keyLabels[pc]}
          </span>
        ))}
      </span>
    </div>
  );
}
