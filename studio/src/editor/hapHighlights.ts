import {
  Facet,
  Prec,
  RangeSetBuilder,
  StateEffect,
  StateField,
  type EditorState,
  type Extension,
  type Transaction,
} from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, type DecorationSet } from '@codemirror/view';
import type { CodeRange, ScheduledHap } from '../session/session.ts';

/** Haps of evaluation `version` of `code` point back into it. */
export interface HighlightFeed {
  code: string;
  version: number;
  locations: CodeRange[];
  queryHaps: () => ScheduledHap[];
}

type Styles = Map<string, string>;

const feedFacet = Facet.define<HighlightFeed, HighlightFeed | null>({ combine: (feeds) => feeds[0] ?? null });

const showStyles = StateEffect.define<Styles>();

const rangeId = ({ from, to }: CodeRange) => `${from}:${to}`;

const feedChanged = (tr: Transaction) => tr.startState.facet(feedFacet) !== tr.state.facet(feedFacet);

function locationMarks(state: EditorState): DecorationSet {
  const feed = state.facet(feedFacet);
  if (feed === null || state.doc.toString() !== feed.code) return Decoration.none;
  const marks = feed.locations
    .filter(({ from, to }) => from < to)
    .map((range) => Decoration.mark({ id: rangeId(range) }).range(range.from, range.to));
  return Decoration.set(marks, true);
}

const locations = StateField.define<DecorationSet>({
  create: locationMarks,
  update: (marks, tr) => (feedChanged(tr) ? locationMarks(tr.state) : marks.map(tr.changes)),
});

const styles = StateField.define<Styles>({
  create: () => new Map(),
  update(value, tr) {
    for (const effect of tr.effects) if (effect.is(showStyles)) return effect.value;
    return feedChanged(tr) ? new Map() : value;
  },
});

const highlights = EditorView.decorations.compute([locations, styles], (state) => {
  const active = state.field(styles);
  const builder = new RangeSetBuilder<Decoration>();
  for (const iter = state.field(locations).iter(); iter.value !== null; iter.next()) {
    const style = active.get(iter.value.spec.id);
    if (style !== undefined) builder.add(iter.from, iter.to, Decoration.mark({ attributes: { style } }));
  }
  return builder.finish();
});

function stylesOf(haps: ScheduledHap[]): Styles {
  const latest = new Map<string, ScheduledHap>();
  for (const hap of haps) {
    for (const range of hap.locations) {
      const id = rangeId(range);
      if ((latest.get(id)?.start ?? -Infinity) < hap.start) latest.set(id, hap);
    }
  }
  return new Map(
    [...latest].map(([id, hap]) => [
      id,
      hap.markcss || `outline: solid 2px ${hap.color ?? 'var(--color-base-content)'}`,
    ]),
  );
}

const sameStyles = (a: Styles, b: Styles) => a.size === b.size && [...a].every(([id, style]) => b.get(id) === style);

const framePoller = ViewPlugin.define((view) => {
  let frame = requestAnimationFrame(function poll() {
    frame = requestAnimationFrame(poll);
    const feed = view.state.facet(feedFacet);
    if (feed === null) return;
    const next = stylesOf(feed.queryHaps().filter(({ version }) => version === feed.version));
    if (!sameStyles(next, view.state.field(styles))) view.dispatch({ effects: showStyles.of(next) });
  });
  return { destroy: () => cancelAnimationFrame(frame) };
});

export const hapHighlights: Extension = Prec.highest([locations, styles, highlights]);

export const highlightFeed = (feed: HighlightFeed | null): Extension =>
  feed === null ? [] : [feedFacet.of(feed), framePoller];
