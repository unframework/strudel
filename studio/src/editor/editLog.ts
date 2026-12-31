import { history, invertedEffects } from '@codemirror/commands';
import {
  Annotation,
  StateEffect,
  StateField,
  type ChangeDesc,
  type ChangeSet,
  type EditorState,
  type Extension,
  Transaction,
  type Text,
} from '@codemirror/state';
import type { CodeRange } from '../session/session.ts';
import { playingFacet, type PlayingFeed } from './playing.ts';

/** One call's text between two edits of it, the same object whenever undo or redo returns to it. */
export interface SiteRevision {
  readonly text: string;
}

export interface Edit {
  changes: ChangeSet;
  gesture: WidgetGesture | undefined;
  /** For an undo or redo, the position whose doc it brings back. */
  restores: number | null;
}

/** Edits since the doc was loaded. Position `n` is the doc after the first `n` of them. */
export interface EditLog {
  id: number;
  edits: readonly Edit[];
  docs: readonly Text[];
  revisions: Map<string, SiteRevision>;
}

/** A position in some editor's log, which code sent off for evaluation carries along. */
export interface EditLogMarker {
  log: number;
  position: number;
}

/** A drag or a run of keypresses on a widget, whose edits undo together. */
export interface WidgetGesture {
  readonly startedAt: number;
}

export const startGesture = (): WidgetGesture => ({ startedAt: Date.now() });

const widgetGesture = Annotation.define<WidgetGesture>();

/** Marks an edit made by a site's widget. */
export const widgetEdit = (gesture: WidgetGesture) => [
  widgetGesture.of(gesture),
  // history splits edits by time, which would break up a slow drag
  Transaction.time.of(gesture.startedAt),
];

const restorePosition = StateEffect.define<number>();

function restoredPosition({ docs }: EditLog, tr: Transaction): number | null {
  const positions = tr.effects.filter((effect) => effect.is(restorePosition)).map(({ value }) => value);
  if (positions.length === 0) return null;
  const position = Math.min(...positions);
  return docs[position].eq(tr.newDoc) ? position : null;
}

let lastLogId = 0;

const logField = StateField.define<EditLog>({
  create: (state) => ({ id: ++lastLogId, edits: [], docs: [state.doc], revisions: new Map() }),
  update(log, tr) {
    if (!tr.docChanged) return log;
    const edit = {
      changes: tr.changes,
      gesture: tr.annotation(widgetGesture),
      restores: restoredPosition(log, tr),
    };
    return { ...log, edits: [...log.edits, edit], docs: [...log.docs, tr.newDoc] };
  },
});

export const readLog = (state: EditorState): EditLog => state.field(logField);

export function getEditLogMarker(state: EditorState): EditLogMarker {
  const { id, edits } = readLog(state);
  return { log: id, position: edits.length };
}

export const editLog: Extension = [
  logField,
  invertedEffects.of((tr) => (tr.docChanged ? [restorePosition.of(readLog(tr.startState).edits.length)] : [])),
];

/** Undo history with a step per widget gesture, never joined with typing. */
export const editHistory: Extension = history({
  joinToEvent(tr, isAdjacent) {
    const gesture = tr.annotation(widgetGesture);
    const isSameGesture = readLog(tr.startState).edits.at(-1)?.gesture === gesture;
    return isSameGesture && (isAdjacent || gesture !== undefined);
  },
});

/** Whether `changes` replaces, removes or adds anything inside `range` of the doc before it. */
export function isTouched(changes: ChangeDesc, { from, to }: CodeRange): boolean {
  let touched = false;
  changes.iterChangedRanges((changedFrom, changedTo) => {
    if (changedFrom < to && changedTo > from) touched = true;
  });
  return touched;
}

/** The revision of the call at `range` in the doc at `position`, found by tracing it back to the edit that wrote it. */
export function revisionAt({ edits, docs, revisions }: EditLog, position: number, range: CodeRange): SiteRevision {
  let { from, to } = range;
  while (position > 0) {
    const { changes, restores } = edits[position - 1];
    if (restores !== null) {
      position = restores;
      continue;
    }
    const inverted = changes.invertedDesc;
    if (isTouched(inverted, { from, to })) break;
    from = inverted.mapPos(from, 1);
    to = inverted.mapPos(to, -1);
    position--;
  }

  const key = `${position}:${from}:${to}`;
  let revision = revisions.get(key);
  if (revision === undefined) {
    revision = { text: docs[position].sliceString(from, to) };
    revisions.set(key, revision);
  }
  return revision;
}

const isMarker = (value: unknown): value is EditLogMarker =>
  typeof value === 'object' && value !== null && 'log' in value && 'position' in value;

/** Where in the log the evaluated code is, if anywhere. */
function evaluatedPosition({ id, docs }: EditLog, { code, meta }: PlayingFeed): number | null {
  const position = isMarker(meta) && meta.log === id ? meta.position : 0;
  return docs[position]?.toString() === code ? position : null;
}

/** Regions of the doc that `feed` refers to, at every position from the evaluated one to the current one. */
export interface TrackedRegions<T> {
  feed: PlayingFeed;
  start: number;
  steps: readonly T[];
}

export const currentRegions = <T>(tracked: TrackedRegions<T> | null): T | undefined => tracked?.steps.at(-1);

/**
 * Follows regions of the playing evaluation's code through the edits made since that code was read.
 * Undoing back to a position since then returns to the regions it had.
 */
export function trackedRegionsField<T>(
  locate: (feed: PlayingFeed, log: EditLog, position: number) => T,
  follow: (value: T, edit: Edit, log: EditLog, position: number) => T,
): StateField<TrackedRegions<T> | null> {
  function catchUp({ feed, start, steps }: TrackedRegions<T>, log: EditLog): TrackedRegions<T> {
    const next = [...steps];
    while (start + next.length <= log.edits.length) {
      const position = start + next.length;
      const edit = log.edits[position - 1];
      const isRestorable = edit.restores !== null && edit.restores >= start;
      next.push(isRestorable ? next[edit.restores! - start] : follow(next.at(-1)!, edit, log, position));
    }
    return { feed, start, steps: next };
  }

  function begin(state: EditorState): TrackedRegions<T> | null {
    const feed = state.facet(playingFacet);
    if (feed === null) return null;
    const log = readLog(state);
    const start = evaluatedPosition(log, feed);
    return start === null ? null : catchUp({ feed, start, steps: [locate(feed, log, start)] }, log);
  }

  return StateField.define<TrackedRegions<T> | null>({
    create: begin,
    update(tracked, tr) {
      if (tr.startState.facet(playingFacet) !== tr.state.facet(playingFacet)) return begin(tr.state);
      return tracked !== null && tr.docChanged ? catchUp(tracked, readLog(tr.state)) : tracked;
    },
  });
}
