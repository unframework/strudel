import { errorMessage } from '../helpers/errorMessage.ts';
import { Notifier } from '../helpers/notifier.ts';
import type { LoadPattern } from '../patterns/loadPattern.ts';
import type { PatternStore, StoredPattern } from '../patterns/patternStore.ts';

export type StageLoading = { id: string; status: 'pending' } | { id: string; status: 'failed'; error: string };

export interface StageSnapshot {
  pattern: StoredPattern;
  loading: StageLoading | null;
}

export class Stage extends Notifier {
  private snapshot: StageSnapshot;
  private code: string;
  private run: AbortController | null = null;

  constructor(
    private readonly store: PatternStore,
    private readonly loadPattern: LoadPattern,
    id: string,
  ) {
    super();
    const pattern = store.get(id);
    this.snapshot = { pattern, loading: null };
    this.code = pattern.code;
  }

  getSnapshot = (): StageSnapshot => this.snapshot;

  getCode = (): string => this.code;

  edit = (code: string): void => {
    this.code = code;
  };

  submit = (go: (code: string, source: string) => void): void => {
    if (this.snapshot.loading === null) go(this.code, this.snapshot.pattern.id);
  };

  load = (id: string): void => {
    const { pattern, loading } = this.snapshot;
    if (loading?.id === id && loading.status === 'pending') return;

    this.run?.abort();
    this.run = null;
    if (id === pattern.id) {
      if (loading !== null) this.update({ pattern, loading: null });
      return;
    }

    const run = new AbortController();
    this.run = run;
    this.update({ pattern, loading: { id, status: 'pending' } });

    this.loadPattern(id, run.signal).then(
      (next) => {
        if (run === this.run) this.swap(next);
      },
      (err: unknown) => {
        if (run !== this.run) return;
        this.run = null;
        this.update({ pattern, loading: { id, status: 'failed', error: errorMessage(err) } });
      },
    );
  };

  private swap(next: StoredPattern) {
    this.store.save(this.snapshot.pattern.id, this.code);
    this.run = null;
    this.code = next.code;
    this.update({ pattern: next, loading: null });
  }

  private update(snapshot: StageSnapshot) {
    this.snapshot = snapshot;
    this.notify();
  }
}
