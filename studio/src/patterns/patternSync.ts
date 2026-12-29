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
