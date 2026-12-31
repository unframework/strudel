import type { SliderMount } from '@strudel/core/slider.mjs';
import clsx from 'clsx';
import { useRef } from 'react';
import { useRelativeDrag } from '../helpers/useRelativeDrag.ts';
import { Notifier } from '../helpers/notifier.ts';
import { useSnapshot } from '../helpers/useSnapshot.ts';
import { startGesture, type SiteRevision, type WidgetGesture } from './editLog.ts';
import type { KeyHandler, SiteContext, SiteWidget } from './siteWidget.ts';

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

/** `value` on the slider's grid, which is a round fraction of the range unless the call sets a step. */
export function snap(value: number, { min, max, step }: Pick<SliderCall, 'min' | 'max' | 'step'>): number {
  const grid = step || 10 ** Math.floor(Math.log10((max - min) / 1000));
  const snapped = min + Math.round((value - min) / grid) * grid;
  return Number(Math.min(max, Math.max(min, snapped)).toPrecision(12));
}

const FINE_DRAG = 0.1;
const NUDGE = 0.02;
const FINE_NUDGE = 0.002;
const KEY_RUN_MS = 500;

/** Gives each keypress its gesture, shared by presses in quick succession. */
function trackKeyRuns(): () => WidgetGesture {
  let gesture = startGesture();
  let lastAt = -Infinity;
  return () => {
    const now = Date.now();
    if (now - lastAt >= KEY_RUN_MS) gesture = startGesture();
    lastAt = now;
    return gesture;
  };
}

// revisions holding a finished value, as opposed to a half-typed one
const settled = new WeakSet<SiteRevision>();

interface SliderSnapshot {
  value: number;
  /** Whether the text says something else than what is heard. */
  isStale: boolean;
  isLocked: boolean;
  isCaretFocused: boolean;
}

export class SliderSiteWidget extends Notifier implements SiteWidget {
  static readonly position = 'before';
  readonly node = (<SliderView widget={this} />);
  readonly mount: SliderMount;
  private revision: SiteRevision;
  private isCaretFocused = false;
  private snapshot: SliderSnapshot;
  private drag: { gesture: WidgetGesture; startText: string; value: number } | null = null;
  private readonly currentInputGesture = trackKeyRuns();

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
    this.refresh();
  }

  handleCaretFocus(signal: AbortSignal): KeyHandler {
    this.setCaretFocused(true);
    signal.addEventListener('abort', () => this.setCaretFocused(false));

    const currentGesture = trackKeyRuns();
    return ({ key, altKey, shiftKey, ctrlKey, metaKey }) => {
      if (!altKey || ctrlKey || metaKey) return false;
      if (key === 'ArrowUp') return this.nudge(1, shiftKey, currentGesture());
      if (key === 'ArrowDown') return this.nudge(-1, shiftKey, currentGesture());
      return false;
    };
  }

  startDrag(): boolean {
    const call = this.editableCall();
    if (call === null) return false;
    this.drag = { gesture: startGesture(), startText: this.revision.text, value: call.value };
    return true;
  }

  /** Moves the dragged value by a fraction of the range. */
  dragBy(fraction: number, isFine: boolean) {
    if (this.drag === null) return;
    const { min, max } = this.mount;
    const moved = this.drag.value + fraction * (max - min) * (isFine ? FINE_DRAG : 1);
    this.drag.value = Math.min(max, Math.max(min, moved));
    this.write(this.drag.value, this.drag.gesture);
  }

  cancelDrag() {
    if (this.drag !== null && this.revision.text !== this.drag.startText) {
      this.edit(this.drag.startText, this.drag.gesture);
    }
    this.drag = null;
  }

  endDrag() {
    this.drag = null;
  }

  setFromInput(value: number) {
    this.write(value, this.currentInputGesture());
  }

  private setCaretFocused(isCaretFocused: boolean) {
    this.isCaretFocused = isCaretFocused;
    this.refresh();
  }

  private nudge(direction: 1 | -1, isFine: boolean, gesture: WidgetGesture): boolean {
    const call = this.editableCall();
    if (call === null) return false;
    const { min, max, step } = this.mount;
    const amount = step || (max - min) * (isFine ? FINE_NUDGE : NUDGE);
    return this.write(call.value + direction * amount, gesture);
  }

  private write(value: number, gesture: WidgetGesture): boolean {
    const call = this.editableCall();
    return call !== null && this.edit(call.withValue(String(snap(value, this.mount))), gesture);
  }

  private edit(text: string, gesture: WidgetGesture): boolean {
    const revision = this.site.onEdit(text, gesture);
    if (revision !== null) settled.add(revision);
    return revision !== null;
  }

  /** The call as written, unless only another evaluation can catch up with it. */
  private editableCall(): SliderCall | null {
    const call = parseSlider(this.revision.text);
    const { min, max, step } = this.mount;
    return call !== null && min < max && call.min === min && call.max === max && call.step === step ? call : null;
  }

  private refresh() {
    this.snapshot = this.read();
    this.notify();
  }

  private read(): SliderSnapshot {
    const { isCaretFocused } = this;
    const call = this.editableCall();
    const current = this.mount.get();
    return call === null
      ? { value: current, isStale: this.revision !== this.site.initialRevision, isLocked: true, isCaretFocused }
      : { value: call.value, isStale: call.value !== current, isLocked: false, isCaretFocused };
  }
}

function SliderView({ widget }: { widget: SliderSiteWidget }) {
  const { value, isStale, isLocked, isCaretFocused } = useSnapshot(widget);
  const { min, max, step } = widget.mount;
  const trackRef = useRef<HTMLSpanElement>(null);
  const { isDragging, handlers } = useRelativeDrag(trackRef, {
    onStart: () => widget.startDrag(),
    onMove: (fraction, isFine) => widget.dragBy(fraction, isFine),
    onCancel: () => widget.cancelDrag(),
    onEnd: () => widget.endDrag(),
  });

  const percent = (at: number) => (min < max ? Math.min(1, Math.max(0, (at - min) / (max - min))) * 100 : 0);
  const position = percent(value);
  const origin = max > 0 ? percent(0) : 0;

  const isActive = isDragging || isCaretFocused;
  const fill = isLocked ? 'bg-slider-bracket' : 'bg-slider-fill';

  return (
    <span
      {...handlers}
      className={clsx(
        'relative mr-1 ml-0.5 inline-block h-[1em] w-[5em] touch-none align-middle select-none',
        isLocked
          ? 'text-slider-track'
          : [
              'cursor-ew-resize focus-within:text-slider-fill hover:text-slider-fill',
              isActive ? 'text-slider-fill' : 'text-slider-bracket',
            ],
        isStale && 'opacity-40',
      )}
    >
      <span className="absolute inset-y-0 left-0 w-1 border-y border-l" />
      <span className="absolute inset-y-0 right-0 w-1 border-y border-r" />
      <span ref={trackRef} className="absolute inset-[3px] bg-slider-track">
        <span
          className={clsx('absolute inset-y-0', fill)}
          style={{ left: `${Math.min(origin, position)}%`, width: `${Math.abs(position - origin)}%` }}
        />
        <span
          className={clsx('absolute inset-y-0 w-0.5', fill)}
          style={{ left: `${position}%`, translate: `-${position}%` }}
        />
        <input
          type="range"
          aria-label="slider"
          className="pointer-events-none absolute inset-0 size-full opacity-0"
          min={min}
          max={max}
          step={step || 'any'}
          value={value}
          disabled={isLocked}
          onChange={(event) => widget.setFromInput(event.target.valueAsNumber)}
        />
      </span>
    </span>
  );
}
