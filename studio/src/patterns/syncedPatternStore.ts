import { createClient } from '@supabase/supabase-js';
import { importSupasync } from './importSupasync.ts';
import { LocalPatternStore } from './localPatternStore.ts';
import type { PatternStore } from './patternStore.ts';
import { SyncQueue, syncPatterns } from './patternSync.ts';
import { createSupabaseRemote } from './supabaseRemote.ts';

const env = import.meta.env;

/** Local-first store, synced to Supabase and importing old Strudel UI patterns when configured. */
export function openSyncedPatternStore(): PatternStore {
  const local = new LocalPatternStore();

  if (env.VITE_PATTERNS_SUPABASE_URL && env.VITE_PATTERNS_SUPABASE_KEY) {
    const remote = createSupabaseRemote(createClient(env.VITE_PATTERNS_SUPABASE_URL, env.VITE_PATTERNS_SUPABASE_KEY));
    const queue = new SyncQueue(
      () => syncPatterns(local, remote),
      (error) => console.error('pattern sync failed', error),
    );
    local.subscribe(queue.request);
    window.addEventListener('online', queue.request);
    window.addEventListener('focus', queue.request);
    queue.request();
  }

  if (env.VITE_SUPASYNC_URL && env.VITE_SUPASYNC_KEY) {
    importSupasync(createClient(env.VITE_SUPASYNC_URL, env.VITE_SUPASYNC_KEY), local).catch((error) =>
      console.error('supasync import failed', error),
    );
  }

  return local;
}
