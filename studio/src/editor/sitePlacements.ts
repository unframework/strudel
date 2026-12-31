import type { ChangeDesc } from '@codemirror/state';
import type { CodeRange } from '../session/session.ts';
import { isTouched, revisionAt, trackedRegionsField, type SiteRevision } from './editLog.ts';

export interface Placement extends CodeRange {
  revision: SiteRevision;
}

function isReplaced(changes: ChangeDesc, { from, to }: CodeRange): boolean {
  let replaced = false;
  changes.iterChangedRanges((changedFrom, changedTo) => {
    if (changedFrom <= from && changedTo >= to) replaced = true;
  });
  return replaced;
}

/** Where each of the playing evaluation's sites is in the doc, or null while it is hidden. */
export const sitePlacements = trackedRegionsField<(Placement | null)[]>(
  ({ sites }, log, position) =>
    sites.map(({ from, to }) => ({ from, to, revision: revisionAt(log, position, { from, to }) })),
  (placed, edit, log, position) =>
    placed.map((placement) => {
      if (placement === null || isReplaced(edit.changes, placement)) return null;
      const from = edit.changes.mapPos(placement.from, 1);
      const to = edit.changes.mapPos(placement.to, -1);
      if (from >= to) return null;

      const isSameText = edit.restores === null && !isTouched(edit.changes, placement);
      return { from, to, revision: isSameText ? placement.revision : revisionAt(log, position, { from, to }) };
    }),
);
