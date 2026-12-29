import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { rankByName } from '../helpers/matchName.ts';
import { Notifier } from '../helpers/notifier.ts';
import { newestFirst, type PatternStore, type PatternSummary, type StoredPattern } from './patternStore.ts';

export interface PatternRow {
  id: string;
  name: string;
  headRevId: string;
  modifiedAt: number;
}

export interface RevisionRow {
  id: string;
  patternId: string;
  parentId: string | null;
  code: string;
  createdAt: number;
}

// `dirty` is absent once synced, which drops the row out of the dirty index
type Local<T> = T & { dirty?: 1 };

interface PatternDB extends DBSchema {
  patterns: { key: string; value: Local<PatternRow>; indexes: { dirty: 1 } };
  revisions: { key: string; value: Local<RevisionRow>; indexes: { dirty: 1 } };
  meta: { key: string; value: number };
}

export interface ImportedRevision {
  patternId: string;
  name: string;
  code: string;
  createdAt: number;
}

const clean = <T extends object>({ dirty: _, ...row }: Local<T>) => row as T;

// notifies on local edits, not on merged remote rows
export class LocalPatternStore extends Notifier implements PatternStore {
  private readonly dbReady: Promise<IDBPDatabase<PatternDB>>;

  constructor(dbName = 'studio-patterns') {
    super();
    this.dbReady = openDB<PatternDB>(dbName, 2, {
      async upgrade(db, oldVersion, _newVersion, tx) {
        if (oldVersion < 1) {
          db.createObjectStore('patterns', { keyPath: 'id' }).createIndex('dirty', 'dirty');
          db.createObjectStore('revisions', { keyPath: 'id' }).createIndex('dirty', 'dirty');
          db.createObjectStore('meta');
        }
        if (oldVersion === 1) {
          // untitled imports were named by id
          for await (const cursor of tx.objectStore('patterns')) {
            if (cursor.value.name === cursor.value.id) await cursor.update({ ...cursor.value, name: '' });
          }
        }
      },
    });
  }

  async search(query: string): Promise<PatternSummary[]> {
    const db = await this.dbReady;
    const tx = db.transaction(['patterns', 'revisions']);
    const revisions = tx.objectStore('revisions');
    const patterns = await tx.objectStore('patterns').getAll();
    const summaries = await Promise.all(
      patterns.map(async ({ id, name, headRevId, modifiedAt }) => ({
        id,
        name,
        editedAt: (await revisions.get(headRevId))?.createdAt ?? modifiedAt,
      })),
    );
    return rankByName(query, newestFirst(summaries)).map(({ item }) => item);
  }

  async get(id: string): Promise<StoredPattern> {
    const db = await this.dbReady;
    const pattern = await db.get('patterns', id);
    if (pattern === undefined) throw new Error(`no pattern ${id}`);
    const head = await db.get('revisions', pattern.headRevId);
    if (head === undefined) throw new Error(`pattern ${id} is not synced yet`);
    return { id, name: pattern.name, code: head.code, editedAt: head.createdAt };
  }

  async save(id: string, code: string) {
    const db = await this.dbReady;
    const tx = db.transaction(['patterns', 'revisions'], 'readwrite');
    const patterns = tx.objectStore('patterns');
    const revisions = tx.objectStore('revisions');

    const pattern = await patterns.get(id);
    if (pattern === undefined) throw new Error(`no pattern ${id}`);
    const head = await revisions.get(pattern.headRevId);
    if (head?.code === code) return;

    const now = Date.now();
    const revisionId = crypto.randomUUID();
    await revisions.put({
      id: revisionId,
      patternId: id,
      parentId: pattern.headRevId,
      code,
      createdAt: now,
      dirty: 1,
    });
    await patterns.put({ ...pattern, headRevId: revisionId, modifiedAt: now, dirty: 1 });
    await tx.done;

    this.notify();
  }

  async dirtyRevisions() {
    const db = await this.dbReady;
    return (await db.getAllFromIndex('revisions', 'dirty')).map(clean);
  }

  async unsyncedRevisionCount() {
    const db = await this.dbReady;
    return db.countFromIndex('revisions', 'dirty');
  }

  async dirtyPatterns() {
    const db = await this.dbReady;
    return (await db.getAllFromIndex('patterns', 'dirty')).map(clean);
  }

  async markRevisionsSynced(ids: readonly string[]) {
    const db = await this.dbReady;
    const tx = db.transaction('revisions', 'readwrite');
    for (const id of ids) {
      const revision = await tx.store.get(id);
      if (revision !== undefined) await tx.store.put(clean(revision));
    }
    await tx.done;
  }

  /** Keeps the row dirty if it was edited again since `synced` was read. */
  async markPatternSynced(synced: PatternRow) {
    const db = await this.dbReady;
    const tx = db.transaction('patterns', 'readwrite');
    const pattern = await tx.store.get(synced.id);
    if (pattern?.modifiedAt === synced.modifiedAt) await tx.store.put(clean(pattern));
    await tx.done;
  }

  /** Newest head wins; returns head revision ids missing locally. */
  async mergePatterns(remotePatterns: readonly PatternRow[]) {
    const db = await this.dbReady;
    const tx = db.transaction(['patterns', 'revisions'], 'readwrite');
    const patterns = tx.objectStore('patterns');
    const revisions = tx.objectStore('revisions');

    const missingHeads: string[] = [];
    for (const remote of remotePatterns) {
      const local = await patterns.get(remote.id);
      if (local !== undefined && local.modifiedAt >= remote.modifiedAt) continue;
      await patterns.put(remote);
      if ((await revisions.getKey(remote.headRevId)) === undefined) missingHeads.push(remote.headRevId);
    }

    await tx.done;
    return missingHeads;
  }

  async addRevisions(remoteRevisions: readonly RevisionRow[]) {
    const db = await this.dbReady;
    const tx = db.transaction('revisions', 'readwrite');
    for (const revision of remoteRevisions) {
      if ((await tx.store.getKey(revision.id)) === undefined) await tx.store.put(revision);
    }
    await tx.done;
  }

  async lastPulledAt(): Promise<number | undefined> {
    const db = await this.dbReady;
    return db.get('meta', 'lastPulledAt');
  }

  async setLastPulledAt(time: number) {
    const db = await this.dbReady;
    await db.put('meta', time, 'lastPulledAt');
  }

  /** Adds a revision with a caller-chosen id, moving the head only if the pattern is new or `replacesHead` allows. */
  async importRevision(
    revisionId: string,
    { patternId, name, code, createdAt }: ImportedRevision,
    replacesHead: (headRevId: string) => boolean,
  ) {
    const db = await this.dbReady;
    const tx = db.transaction(['patterns', 'revisions'], 'readwrite');
    const patterns = tx.objectStore('patterns');
    const revisions = tx.objectStore('revisions');

    const pattern = await patterns.get(patternId);
    if (pattern?.headRevId === revisionId) return;

    const movesHead = pattern === undefined || replacesHead(pattern.headRevId);
    if ((await revisions.getKey(revisionId)) === undefined) {
      const parentId = movesHead ? (pattern?.headRevId ?? null) : null;
      await revisions.put({ id: revisionId, patternId, parentId, code, createdAt, dirty: 1 });
    }
    if (movesHead) {
      await patterns.put({ id: patternId, name, headRevId: revisionId, modifiedAt: Date.now(), dirty: 1 });
    }
    await tx.done;

    this.notify();
  }
}
