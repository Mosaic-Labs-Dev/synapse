-- Finished extraction steps, kept apart from the published course so a failed
-- upload resumes instead of repeating model calls (#137). step_key is a
-- SHA-256 of the step and everything it read; output is the step's JSON.
-- Never edit this file once merged: add a new numbered migration instead.

CREATE TABLE extraction_checkpoints (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  step_key TEXT NOT NULL,
  output TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, step_key)
) STRICT;
