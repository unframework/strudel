-- Times are client epoch milliseconds
CREATE TABLE studio_revisions (
  id TEXT PRIMARY KEY,
  pattern_id TEXT NOT NULL,
  parent_id TEXT,
  code TEXT NOT NULL,
  created_at BIGINT NOT NULL
);

CREATE INDEX studio_revisions_pattern_id ON studio_revisions (pattern_id);

CREATE TABLE studio_patterns (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  head_rev_id TEXT NOT NULL,
  modified_at BIGINT NOT NULL
);

CREATE INDEX studio_patterns_modified_at ON studio_patterns (modified_at);

-- Permissive RLS (private project, anon key is the credential)
ALTER TABLE studio_revisions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "allow_all" ON studio_revisions FOR ALL USING (true) WITH CHECK (true);

ALTER TABLE studio_patterns ENABLE ROW LEVEL SECURITY;
CREATE POLICY "allow_all" ON studio_patterns FOR ALL USING (true) WITH CHECK (true);
