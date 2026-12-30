// @vitest-environment happy-dom
import { beforeEach, test } from 'vitest';
import assert from 'node:assert/strict';
import { SettingsStore } from './settings.ts';

beforeEach(() => localStorage.clear());

test('starts from defaults and persists updates across instances', () => {
  const store = new SettingsStore(localStorage);
  assert.deepEqual(store.getSnapshot().customOscUrl, { enabled: false, text: '' });

  store.update('customOscUrl', (value) => ({ ...value, text: 'ws://rig:8080' }));
  store.update('customOscUrl', (value) => ({ ...value, enabled: true }));

  assert.deepEqual(new SettingsStore(localStorage).getSnapshot().customOscUrl, {
    enabled: true,
    text: 'ws://rig:8080',
  });
});

test('falls back to defaults on unreadable storage', () => {
  localStorage.setItem('studio.settings', '{not json');
  assert.deepEqual(new SettingsStore(localStorage).getSnapshot().customOscUrl, { enabled: false, text: '' });
});

test('notifies subscribers with a fresh snapshot', () => {
  const store = new SettingsStore(localStorage);
  const before = store.getSnapshot();
  let calls = 0;
  store.subscribe(() => calls++);

  store.update('customOscUrl', (value) => ({ ...value, enabled: true }));

  assert.equal(calls, 1);
  assert.notEqual(store.getSnapshot(), before);
});
