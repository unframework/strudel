import type { Meta, StoryObj } from '@storybook/react-vite';
import { staticSync } from './fakeSync.ts';
import type { SyncSnapshot } from './patternSync.ts';
import { PatternSyncProvider } from './PatternSyncProvider.tsx';
import { SyncIndicator } from './SyncIndicator.tsx';

const syncedAt = Date.parse('2026-12-29T14:30:00');

const story = (snapshot: Partial<SyncSnapshot>): StoryObj => ({
  render: () => (
    <div className="flex justify-end bg-base-200 p-1">
      <PatternSyncProvider sync={staticSync(snapshot)}>
        <SyncIndicator />
      </PatternSyncProvider>
    </div>
  ),
});

const meta = {
  title: 'SyncIndicator',
} satisfies Meta;

export default meta;

export const Counting = story({});
export const Synced = story({ unsyncedCount: 0, lastSyncedAt: syncedAt });
export const Unsynced = story({ unsyncedCount: 3, lastSyncedAt: syncedAt });
export const Syncing = story({ running: true, unsyncedCount: 1, lastSyncedAt: syncedAt });
export const Offline = story({ online: false, unsyncedCount: 2, lastSyncedAt: syncedAt });
export const Failed = story({ unsyncedCount: 2, error: 'Failed to fetch' });
export const NotConfigured = story({ configured: false, unsyncedCount: 5, error: 'sync is not configured' });
