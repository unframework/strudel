import { createClient } from '@supabase/supabase-js';
import { importSupasync } from './importSupasync.ts';
import { LocalPatternStore } from './localPatternStore.ts';
import { PatternSync } from './patternSync.ts';
import { createSupabaseRemote } from './supabaseRemote.ts';

const env = import.meta.env;

/** Local-first store, synced to Supabase and importing old Strudel UI patterns when configured. */
export function openPatternStore() {
  const store = new LocalPatternStore();

  const remote =
    env.VITE_PATTERNS_SUPABASE_URL && env.VITE_PATTERNS_SUPABASE_KEY
      ? createSupabaseRemote(createClient(env.VITE_PATTERNS_SUPABASE_URL, env.VITE_PATTERNS_SUPABASE_KEY))
      : null;
  const sync = new PatternSync(store, remote);

  if (env.VITE_SUPASYNC_URL && env.VITE_SUPASYNC_KEY) {
    importSupasync(createClient(env.VITE_SUPASYNC_URL, env.VITE_SUPASYNC_KEY), store).catch((error) =>
      console.error('supasync import failed', error),
    );
  }

  return { store, sync };
}
