import type { SliderMount } from '@strudel/core/slider.mjs';
import clsx from 'clsx';
import { Notifier } from '../helpers/notifier.ts';
import { useSnapshot } from '../helpers/useSnapshot.ts';
import type { SiteRevision } from './editLog.ts';
import type { SiteContext, SiteWidget } from './siteWidget.ts';

const number = String.raw`[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?`;
const literalCall = new RegExp(String.raw`^(slider\s*\(\s*)(${number})((?:\s*,\s*${number}){0,3})\s*,?\s*\)$`);

interface SliderCall {
  value: number;
  min: number;
  max: number;
  step?: number;
  withValue(value: string): string;
}

/** The call's arguments, or null unless they are all plain numbers. */
export function parseSlider(text: string): SliderCall | null {
  const match = literalCall.exec(text);
  if (match === null) return null;
  const [, head, value, rest] = match;
  const [min = 0, max = 1, step] = rest.split(',').slice(1).map(Number);
  return {
    value: Number(value),
    min,
    max,
    step,
    withValue: (next) => head + next + text.slice(head.length + value.length),
  };
}

// revisions holding a finished value, as opposed to a half-typed one
const settled = new WeakSet<SiteRevision>();

interface SliderSnapshot {
  value: number;
  /** Whether the text says something else than what is heard. */
  isStale: boolean;
  isLocked: boolean;
}

export class SliderSiteWidget extends Notifier implements SiteWidget {
  readonly node = (<SliderView widget={this} />);
  readonly mount: SliderMount;
  private revision: SiteRevision;
  private snapshot: SliderSnapshot;

  constructor(private readonly site: SiteContext<SliderMount>) {
    super();
    this.mount = site.mounts[0];
    this.revision = site.initialRevision;
    settled.add(site.initialRevision);
    this.snapshot = this.read();
  }

  getSnapshot = () => this.snapshot;

  update(revision: SiteRevision) {
    this.revision = revision;
    const call = this.editableCall();
    if (call !== null && settled.has(revision)) this.site.mounts.forEach((mount) => mount.set(call.value));
    this.snapshot = this.read();
    this.notify();
  }

  drag(value: string) {
    const call = this.editableCall();
    const revision = call && this.site.onEdit(call.withValue(value));
    if (revision !== null) settled.add(revision);
  }

  /** The call as written, unless only another evaluation can catch up with it. */
  private editableCall(): SliderCall | null {
    const call = parseSlider(this.revision.text);
    const { min, max, step } = this.mount;
    return call !== null && call.min === min && call.max === max && call.step === step ? call : null;
  }

  private read(): SliderSnapshot {
    const call = this.editableCall();
    const current = this.mount.get();
    return call === null
      ? { value: current, isStale: this.revision !== this.site.initialRevision, isLocked: true }
      : { value: call.value, isStale: call.value !== current, isLocked: false };
  }
}

function SliderView({ widget }: { widget: SliderSiteWidget }) {
  const { value, isStale, isLocked } = useSnapshot(widget);
  const { min, max, step = (max - min) / 1000 } = widget.mount;
  return (
    <input
      type="range"
      aria-label="slider"
      className={clsx('mr-0.5 ml-1 h-[1em] w-16 align-middle', isStale && 'opacity-40')}
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={isLocked}
      onChange={(event) => widget.drag(event.target.value)}
    />
  );
}
