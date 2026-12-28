import { errorMessage } from '../helpers/errorMessage.ts';
import { Notifier } from '../helpers/notifier.ts';

export type Search<Hit> = (query: string, signal: AbortSignal) => Promise<readonly Hit[]>;

export interface SearchResults<Hit> {
  query: string;
  hits: readonly Hit[];
}

export interface SearchSnapshot<Hit> {
  results: SearchResults<Hit> | null;
  pending: boolean;
  error: string | null;
}

export class SearchTracker<Hit> extends Notifier {
  private snapshot: SearchSnapshot<Hit> = { results: null, pending: false, error: null };
  private current: AbortController | null = null;

  getSnapshot = (): SearchSnapshot<Hit> => this.snapshot;

  run(search: Search<Hit>, query: string): void {
    this.cancel();
    const run = new AbortController();
    this.current = run;
    this.update({ pending: true });

    search(query, run.signal).then(
      (hits) => {
        if (run === this.current) this.update({ results: { query, hits }, pending: false, error: null });
      },
      (err: unknown) => {
        if (run === this.current) this.update({ pending: false, error: errorMessage(err) });
      },
    );
  }

  cancel(): void {
    this.current?.abort();
    this.current = null;
  }

  private update(changes: Partial<SearchSnapshot<Hit>>) {
    this.snapshot = { ...this.snapshot, ...changes };
    this.notify();
  }
}
