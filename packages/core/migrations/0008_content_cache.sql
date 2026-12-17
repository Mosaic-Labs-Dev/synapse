-- Generated questions and lessons kept for reuse (#150, ADR-0069, ADR-0124).
-- One learner per entry; deleting the learner deletes the entries (ADR-0006).
-- There is no eviction or expiry: an entry stops matching only when its key
-- changes. Never edit this file once merged: add a new numbered migration.
CREATE TABLE content_cache (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('question', 'lesson')),
  -- Key: sorted, distinct item IDs as a JSON array (ADR-0027), the format,
  -- the origin (ADR-0044) and the generator version.
  item_ids TEXT NOT NULL,
  format TEXT NOT NULL,
  origin TEXT NOT NULL CHECK (origin IN ('generated', 'isomorph')),
  paper_part_id TEXT CHECK ((origin = 'isomorph') = (paper_part_id IS NOT NULL)),
  generator_version TEXT NOT NULL,
  -- The full authored spec as JSON, answer key included. Display reads strip
  -- the rubric and the correct option (ADR-0080).
  spec TEXT NOT NULL,
  -- C4 estimate in logits, NULL when missing (ADR-0093).
  difficulty REAL,
  -- Set once, when the entry is shown. A shown entry is never served again
  -- until #430 / #447 decide otherwise.
  shown_question_id TEXT,
  shown_at TEXT CHECK ((shown_at IS NULL) = (shown_question_id IS NULL)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (learner_id, shown_question_id) REFERENCES questions (learner_id, id) ON DELETE CASCADE
) STRICT;
CREATE INDEX content_cache_key ON content_cache
  (learner_id, kind, format, origin, generator_version, item_ids, paper_part_id);
