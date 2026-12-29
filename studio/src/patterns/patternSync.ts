import { errorMessage } from '../helpers/errorMessage.ts';
import { Notifier } from '../helpers/notifier.ts';
import type { LocalPatternStore, PatternRow, RevisionRow } from './localPatternStore.ts';

export interface PatternRemote {
  /** Idempotent: revisions never change once written. */
  pushRevisions(revisions: readonly RevisionRow[]): Promise<void>;
  /** Last writer wins by `modifiedAt`; an older push is dropped. */
  pushPattern(pattern: PatternRow): Promise<void>;
  pullPatternsSince(time: number): Promise<PatternRow[]>;
  getRevisions(ids: readonly string[]): Promise<RevisionRow[]>;
}

// covers clock skew between devices, since rows carry the writer's clock
const PULL_OVERLAP_MS = 24 * 60 * 60 * 1000;
const CHUNK_SIZE = 50;

export async function syncPatterns(local: LocalPatternStore, remote: PatternRemote) {
  const revisions = await local.dirtyRevisions();
  for (let i = 0; i < revisions.length; i += CHUNK_SIZE) {
    const chunk = revisions.slice(i, i + CHUNK_SIZE);
    await remote.pushRevisions(chunk);
    await local.markRevisionsSynced(chunk.map(({ id }) => id));
  }

  for (const pattern of await local.dirtyPatterns()) {
    await remote.pushPattern(pattern);
    await local.markPatternSynced(pattern);
  }

  const pullStartedAt = Date.now();
  const lastPulledAt = await local.lastPulledAt();
  const since = lastPulledAt === undefined ? 0 : lastPulledAt - PULL_OVERLAP_MS;
  const missingHeads = await local.mergePatterns(await remote.pullPatternsSince(since));
  for (let i = 0; i < missingHeads.length; i += CHUNK_SIZE) {
    await local.addRevisions(await remote.getRevisions(missingHeads.slice(i, i + CHUNK_SIZE)));
  }
  await local.setLastPulledAt(pullStartedAt);
}

/** Runs one sync at a time; a request during a run queues exactly one more. */
export class SyncQueue {
  private running = false;
  private again = false;

  constructor(
    private readonly sync: () => Promise<void>,
    private readonly onError: (error: unknown) => void,
  ) {}

  request = (): void => {
    if (this.running) this.again = true;
    else void this.run();
  };

  private async run() {
    this.running = true;
    do {
      this.again = false;
      try {
        await this.sync();
      } catch (error) {
        this.onError(error);
      }
    } while (this.again);
    this.running = false;
  }
}

export interface SyncSnapshot {
  configured: boolean;
  online: boolean;
  running: boolean;
  /** Undefined until the first count. */
  unsyncedCount: number | undefined;
  lastSyncedAt: number | undefined;
  error: string | null;
}

/** Syncs local edits as they happen; without a remote it stays in error. */
export class PatternSync extends Notifier {
  private snapshot: SyncSnapshot;
  private readonly queue: SyncQueue | null;
  private recounts = 0;

  constructor(
    private readonly local: LocalPatternStore,
    remote: PatternRemote | null,
  ) {
    super();
    this.snapshot = {
      configured: remote !== null,
      online: navigator.onLine,
      running: false,
      unsyncedCount: undefined,
      lastSyncedAt: undefined,
      error: remote === null ? 'sync is not configured' : null,
    };
    this.queue =
      remote &&
      new SyncQueue(
        () => this.run(remote),
        (error) => {
          console.error('pattern sync failed', error);
          this.update({ error: errorMessage(error) });
        },
      );

    local.subscribe(this.onLocalEdit);
    window.addEventListener('online', () => this.setOnline(true));
    window.addEventListener('offline', () => this.setOnline(false));
    window.addEventListener('focus', this.request);
    this.onLocalEdit();
  }

  getSnapshot = (): SyncSnapshot => this.snapshot;

  request = (): void => {
    this.queue?.request();
  };

  private setOnline(online: boolean) {
    this.update({ online });
    if (online) this.request();
  }

  private onLocalEdit = () => {
    void this.recount();
    this.request();
  };

  private async run(remote: PatternRemote) {
    this.update({ running: true });
    try {
      await syncPatterns(this.local, remote);
      this.update({ lastSyncedAt: Date.now(), error: null });
    } finally {
      this.update({ running: false });
      void this.recount();
    }
  }

  private async recount() {
    const recount = ++this.recounts;
    const unsyncedCount = await this.local.unsyncedRevisionCount();
    if (recount === this.recounts) this.update({ unsyncedCount });
  }

  private update(changes: Partial<SyncSnapshot>) {
    this.snapshot = { ...this.snapshot, ...changes };
    this.notify();
  }
}
