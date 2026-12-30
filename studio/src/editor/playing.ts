import { Facet, type EditorState, type Extension, type Transaction } from '@codemirror/state';
import type { EvaluatedPattern, ScheduledHap } from '../session/session.ts';

/** The playing evaluation of `code`, whose ranges point into it. */
export interface PlayingFeed extends Pick<EvaluatedPattern, 'code' | 'version' | 'locations' | 'mounts'> {
  queryHaps: () => ScheduledHap[];
}

export const playingFacet = Facet.define<PlayingFeed, PlayingFeed | null>({ combine: (feeds) => feeds[0] ?? null });

export const playingChanged = (tr: Transaction) => tr.startState.facet(playingFacet) !== tr.state.facet(playingFacet);

/** The feed whose ranges apply to the doc, while it still holds the evaluated code. */
export function matchingFeed(state: EditorState): PlayingFeed | null {
  const feed = state.facet(playingFacet);
  return feed !== null && state.doc.toString() === feed.code ? feed : null;
}

export const playing = (feed: PlayingFeed | null): Extension => (feed === null ? [] : playingFacet.of(feed));
