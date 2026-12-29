import 'fake-indexeddb/auto';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { openDB } from 'idb';
import { LocalPatternStore } from './localPatternStore.ts';

test('upgrading from version 1 clears names that were only the id', async () => {
  const v1 = await openDB('v1-upgrade', 1, {
    upgrade(db) {
      db.createObjectStore('patterns', { keyPath: 'id' }).createIndex('dirty', 'dirty');
      db.createObjectStore('revisions', { keyPath: 'id' }).createIndex('dirty', 'dirty');
      db.createObjectStore('meta');
    },
  });
  await v1.put('patterns', { id: 'x7Kq', name: 'x7Kq', headRevId: 'r1', modifiedAt: 0 });
  await v1.put('patterns', { id: 'b9Zt', name: 'drums', headRevId: 'r2', modifiedAt: 0 });
  v1.close();

  const results = await new LocalPatternStore('v1-upgrade').search('');

  assert.deepEqual(results.map(({ id, name }) => [id, name]).sort(), [
    ['b9Zt', 'drums'],
    ['x7Kq', ''],
  ]);
});
