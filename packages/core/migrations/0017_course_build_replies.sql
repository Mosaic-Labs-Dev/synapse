-- Model replies gathered from a chat host while it builds a course
-- (ADR-0144). Keyed by a hash of the exact request, so a rerun of the
-- extraction reuses each reply instead of asking again.
CREATE TABLE course_build_replies (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  request_hash TEXT NOT NULL,
  reply TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, request_hash)
) STRICT;
