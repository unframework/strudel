import { Annotation, StateField, type EditorState, type Transaction } from '@codemirror/state';
import type { Mount } from '../session/session.ts';
import { matchingFeed, playingChanged } from './playing.ts';

export interface Placed extends Mount {
  isStale: boolean;
}

/** Marks a mount's widget writing into its own call, which keeps the mount current. */
export const widgetEdit = Annotation.define<true>();

const place = (state: EditorState): Placed[] =>
  (matchingFeed(state)?.mounts ?? []).map((mount) => ({ ...mount, isStale: false }));

function follow(placed: Placed[], tr: Transaction): Placed[] {
  const isWidgetEdit = tr.annotation(widgetEdit) === true;
  return placed.flatMap((mount) => {
    const from = tr.changes.mapPos(mount.from, 1);
    const to = tr.changes.mapPos(mount.to, -1);
    if (from >= to) return [];

    let isStale = mount.isStale;
    tr.changes.iterChangedRanges((changedFrom, changedTo) => {
      if (!isWidgetEdit && changedFrom < mount.to && changedTo > mount.from) isStale = true;
    });
    return [{ ...mount, from, to, isStale }];
  });
}

/** The playing evaluation's mounts, following edits to the doc. */
export const placedMounts = StateField.define<Placed[]>({
  create: place,
  update: (placed, tr) => (playingChanged(tr) ? place(tr.state) : tr.docChanged ? follow(placed, tr) : placed),
});
