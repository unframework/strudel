import { Facet, type Extension } from '@codemirror/state';
import type { EvaluatedPattern, ScheduledHap } from '../session/session.ts';

/** The playing evaluation of `code`, whose ranges point into it. */
export interface PlayingFeed extends Pick<EvaluatedPattern, 'code' | 'version' | 'locations' | 'sites'> {
  meta?: unknown;
  queryHaps: () => ScheduledHap[];
}

export const playingFacet = Facet.define<PlayingFeed, PlayingFeed | null>({ combine: (feeds) => feeds[0] ?? null });

export const playing = (feed: PlayingFeed | null): Extension => (feed === null ? [] : playingFacet.of(feed));
