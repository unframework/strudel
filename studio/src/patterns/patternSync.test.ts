// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { LocalPatternStore, type PatternRow, type RevisionRow } from './localPatternStore.ts';
import { PatternSync, SyncQueue, syncPatterns, type PatternRemote } from './patternSync.ts';

function createMemoryRemote() {
  const patterns = new Map<string, PatternRow>();
  const revisions = new Map<string, RevisionRow>();
  const remote: PatternRemote = {
    async pushRevisions(rows) {
      for (const row of rows) if (!revisions.has(row.id)) revisions.set(row.id, row);
    },
    async pushPattern(row) {
      const existing = patterns.get(row.id);
      if (existing === undefined || existing.modifiedAt < row.modifiedAt) patterns.set(row.id, row);
    },
    async pullPatternsSince(time) {
      return [...patterns.values()].filter(({ modifiedAt }) => modifiedAt > time);
    },
    async getRevisions(ids) {
      return ids.flatMap((id) => revisions.get(id) ?? []);
    },
  };
  return { remote, patterns, revisions };
}

let dbCount = 0;
const openDevice = () => new LocalPatternStore(`test-${dbCount++}`);

const addPattern = (device: LocalPatternStore, id: string, code: string) =>
  device.importRevision(`seed-${id}`, { patternId: id, name: id, code, createdAt: Date.now() }, () => false);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: 1_000_000 });
});

afterEach(() => {
  vi.useRealTimers();
});

test('a save is a new head revision whose parent is the previous head', async () => {
  const device = openDevice();
  await addPattern(device, 'p', 'one');
  await device.save('p', 'two');

  assert.equal((await device.get('p')).code, 'two');
  const revisions = await device.dirtyRevisions();
  const byCode = revisions.map(({ code, parentId }) => [code, parentId]).sort();
  assert.deepEqual(byCode, [
    ['one', null],
    ['two', 'seed-p'],
  ]);
});

test('saving unchanged code adds no revision', async () => {
  const device = openDevice();
  await addPattern(device, 'p', 'one');
  await device.save('p', 'one');

  assert.equal((await device.dirtyRevisions()).length, 1);
});

test('a pattern saved on one device reaches another', async () => {
  const { remote } = createMemoryRemote();
  const a = openDevice();
  const b = openDevice();

  await addPattern(a, 'p', 'one');
  await syncPatterns(a, remote);
  await syncPatterns(b, remote);
  assert.equal((await b.get('p')).code, 'one');

  vi.advanceTimersByTime(1000);
  await a.save('p', 'two');
  await syncPatterns(a, remote);
  await syncPatterns(b, remote);
  assert.equal((await b.get('p')).code, 'two');
});

test('synced rows are no longer dirty', async () => {
  const { remote } = createMemoryRemote();
  const device = openDevice();
  await addPattern(device, 'p', 'one');
  await syncPatterns(device, remote);

  assert.deepEqual(await device.dirtyRevisions(), []);
  assert.deepEqual(await device.dirtyPatterns(), []);
});

test('the later edit wins and the earlier one is kept as a revision', async () => {
  const { remote, revisions } = createMemoryRemote();
  const a = openDevice();
  const b = openDevice();
  await addPattern(a, 'p', 'one');
  await syncPatterns(a, remote);
  await syncPatterns(b, remote);

  vi.advanceTimersByTime(1000);
  await a.save('p', 'from a');
  vi.advanceTimersByTime(1000);
  await b.save('p', 'from b');
  await syncPatterns(b, remote);
  await syncPatterns(a, remote);
  await syncPatterns(b, remote);

  assert.equal((await a.get('p')).code, 'from b');
  assert.equal((await b.get('p')).code, 'from b');
  assert.ok([...revisions.values()].some(({ code }) => code === 'from a'));
});

test('pulls overlap the last pull by a day to tolerate clock skew', async () => {
  const { remote, patterns } = createMemoryRemote();
  const device = openDevice();
  await syncPatterns(device, remote);

  const behindClock = Date.now() - 60 * 60 * 1000;
  await remote.pushRevisions([{ id: 'r', patternId: 'p', parentId: null, code: 'skewed', createdAt: behindClock }]);
  patterns.set('p', { id: 'p', name: 'p', headRevId: 'r', modifiedAt: behindClock });
  await syncPatterns(device, remote);

  assert.equal((await device.get('p')).code, 'skewed');
});

test('a sync requested while one runs queues a single follow-up run', async () => {
  vi.useRealTimers();
  let runs = 0;
  let release!: () => void;
  const queue = new SyncQueue(
    async () => {
      runs += 1;
      if (runs === 1) await new Promise<void>((resolve) => (release = resolve));
    },
    (error) => assert.fail(String(error)),
  );

  queue.request();
  queue.request();
  queue.request();
  release();
  await vi.waitFor(() => assert.equal(runs, 2));
});

test('re-importing the same code is a no-op', async () => {
  const device = openDevice();
  const imported = { patternId: 'p', name: 'p', code: 'old', createdAt: 0 };
  await device.importRevision('supasync-p-1', imported, (head) => head.startsWith('supasync-p-'));
  await device.importRevision('supasync-p-1', imported, (head) => head.startsWith('supasync-p-'));

  assert.equal((await device.dirtyRevisions()).length, 1);
});

test('an import does not move a head edited in the studio', async () => {
  const device = openDevice();
  const replacesImport = (head: string) => head.startsWith('supasync-p-');
  await device.importRevision('supasync-p-1', { patternId: 'p', name: 'p', code: 'old', createdAt: 0 }, replacesImport);
  await device.save('p', 'studio edit');
  await device.importRevision(
    'supasync-p-2',
    { patternId: 'p', name: 'p', code: 'old ui edit', createdAt: 0 },
    replacesImport,
  );

  assert.equal((await device.get('p')).code, 'studio edit');
  assert.equal((await device.dirtyRevisions()).length, 3);
});

test('an import moves a head it set before', async () => {
  const device = openDevice();
  const replacesImport = (head: string) => head.startsWith('supasync-p-');
  await device.importRevision('supasync-p-1', { patternId: 'p', name: 'p', code: 'old', createdAt: 0 }, replacesImport);
  await device.importRevision(
    'supasync-p-2',
    { patternId: 'p', name: 'p', code: 'newer', createdAt: 0 },
    replacesImport,
  );

  assert.equal((await device.get('p')).code, 'newer');
});

test('without a remote, sync stays in error and counts edits as unsynced', async () => {
  const device = openDevice();
  const sync = new PatternSync(device, null);
  await addPattern(device, 'p', 'one');
  await device.save('p', 'two');

  await vi.waitFor(() => assert.equal(sync.getSnapshot().unsyncedCount, 2));
  assert.equal(sync.getSnapshot().error, 'sync is not configured');
});

test('a local edit syncs and the unsynced count returns to zero', async () => {
  const { remote, patterns } = createMemoryRemote();
  const device = openDevice();
  const sync = new PatternSync(device, remote);
  await addPattern(device, 'p', 'one');

  await vi.waitFor(() => assert.equal(patterns.get('p')?.id, 'p'));
  await vi.waitFor(() => {
    const { running, unsyncedCount, lastSyncedAt, error } = sync.getSnapshot();
    assert.deepEqual({ running, unsyncedCount, error }, { running: false, unsyncedCount: 0, error: null });
    assert.notEqual(lastSyncedAt, undefined);
  });
});

test('a sync error stays until a later run succeeds', async () => {
  const { remote } = createMemoryRemote();
  let failing = true;
  const flaky: PatternRemote = {
    ...remote,
    async pullPatternsSince(time) {
      if (failing) throw new Error('offline');
      return remote.pullPatternsSince(time);
    },
  };
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const sync = new PatternSync(openDevice(), flaky);

  await vi.waitFor(() => assert.equal(sync.getSnapshot().error, 'offline'));
  failing = false;
  sync.request();
  await vi.waitFor(() => assert.equal(sync.getSnapshot().error, null));
  assert.notEqual(sync.getSnapshot().lastSyncedAt, undefined);
});
