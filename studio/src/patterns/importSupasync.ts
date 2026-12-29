import type { SupabaseClient } from '@supabase/supabase-js';
import type { LocalPatternStore } from './localPatternStore.ts';

interface SupasyncRecord {
  id: string;
  code: string;
  updated_at: string;
}

async function contentHash(code: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
  return Array.from(new Uint8Array(digest).slice(0, 8), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

const patternTitle = (code: string) => code.match(/@title\s+(.+)/)?.[1].trim();

/** Re-runnable: unchanged rows are no-ops, and a studio edit keeps its head over a later old-UI edit. */
export async function importSupasync(client: SupabaseClient, local: LocalPatternStore) {
  const { data, error } = await client.from('patterns').select('id, code, updated_at');
  if (error !== null) throw error;

  for (const { id, code, updated_at } of data as SupasyncRecord[]) {
    const revisionPrefix = `supasync-${id}-`;
    await local.importRevision(
      revisionPrefix + (await contentHash(code)),
      { patternId: id, name: patternTitle(code) ?? id, code, createdAt: Date.parse(updated_at) },
      (headRevId) => headRevId.startsWith(revisionPrefix),
    );
  }
}
