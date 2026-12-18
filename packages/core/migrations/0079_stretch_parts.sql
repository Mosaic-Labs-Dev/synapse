-- Never edit this file once merged: add a new numbered migration.
-- Where a past-paper part came from decides when it may be offered as a
-- stretch question (ADR-0157). 'A' is the course's own material; every part
-- stored so far came from a past paper, so existing rows are 'A'.
ALTER TABLE paper_parts ADD COLUMN source_tier TEXT NOT NULL DEFAULT 'A'
  CHECK (source_tier IN ('A', 'B'));

-- A practice turn that asked a stretch part. Its answer is stored like any
-- other, but its item_id names no topic, so the replay leaves it out and no
-- topic's estimate changes.
CREATE TABLE stretch_turns (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  practice_question_id TEXT NOT NULL UNIQUE,
  file_name TEXT NOT NULL,
  part_key TEXT NOT NULL,
  source_tier TEXT NOT NULL CHECK (source_tier IN ('A', 'B')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (practice_question_id) REFERENCES practice_questions (id) ON DELETE CASCADE
) STRICT;
