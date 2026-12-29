import type { SupabaseClient } from '@supabase/supabase-js';
import type { PatternRow, RevisionRow } from './localPatternStore.ts';
import type { PatternRemote } from './patternSync.ts';

interface PatternRecord {
  id: string;
  name: string;
  head_rev_id: string;
  modified_at: number;
}

interface RevisionRecord {
  id: string;
  pattern_id: string;
  parent_id: string | null;
  code: string;
  created_at: number;
}

const toPatternRecord = (row: PatternRow): PatternRecord => ({
  id: row.id,
  name: row.name,
  head_rev_id: row.headRevId,
  modified_at: row.modifiedAt,
});

const fromPatternRecord = (record: PatternRecord): PatternRow => ({
  id: record.id,
  name: record.name,
  headRevId: record.head_rev_id,
  modifiedAt: record.modified_at,
});

const toRevisionRecord = (row: RevisionRow): RevisionRecord => ({
  id: row.id,
  pattern_id: row.patternId,
  parent_id: row.parentId,
  code: row.code,
  created_at: row.createdAt,
});

const fromRevisionRecord = (record: RevisionRecord): RevisionRow => ({
  id: record.id,
  patternId: record.pattern_id,
  parentId: record.parent_id,
  code: record.code,
  createdAt: record.created_at,
});

function unwrap<T>({ data, error }: { data: T | null; error: Error | null }): T {
  if (error !== null) throw error;
  return data as T;
}

export function createSupabaseRemote(client: SupabaseClient): PatternRemote {
  const patterns = () => client.from('studio_patterns');
  const revisions = () => client.from('studio_revisions');

  return {
    async pushRevisions(rows) {
      unwrap(await revisions().upsert(rows.map(toRevisionRecord), { onConflict: 'id', ignoreDuplicates: true }));
    },

    async pushPattern(row) {
      const record = toPatternRecord(row);
      unwrap(await patterns().upsert(record, { onConflict: 'id', ignoreDuplicates: true }));
      unwrap(await patterns().update(record).eq('id', row.id).lt('modified_at', row.modifiedAt));
    },

    async pullPatternsSince(time) {
      return unwrap<PatternRecord[]>(await patterns().select().gt('modified_at', time)).map(fromPatternRecord);
    },

    async getRevisions(ids) {
      return unwrap<RevisionRecord[]>(await revisions().select().in('id', ids)).map(fromRevisionRecord);
    },
  };
}
