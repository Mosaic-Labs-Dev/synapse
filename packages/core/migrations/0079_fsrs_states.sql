-- Per-item FSRS memory (ADR-0010, ADR-0077, #167). One row per learner, course
-- and item: the state after the last graded review. It is a cache of a replay
-- of the learner's attempts, so it can always be rebuilt and then deleted.
-- Deferred reviews (ADR-0077) leave the state row alone and are recorded in
-- fsrs_deferrals with the reason. Times are UTC.
CREATE TABLE fsrs_states (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  course_digest TEXT NOT NULL,
  item_id TEXT NOT NULL,
  stability REAL NOT NULL CHECK (stability > 0),
  difficulty REAL NOT NULL CHECK (difficulty >= 1 AND difficulty <= 10),
  last_review TEXT NOT NULL,
  due TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, course_digest, item_id)
) STRICT;

CREATE TABLE fsrs_deferrals (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  course_digest TEXT NOT NULL,
  item_id TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN (
    'missing-mark', 'contested-mark', 'guess', 'aided-success', 'help-unknown',
    'no-retrieval-verdict', 'ambiguous'
  )),
  observed_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;
CREATE INDEX fsrs_deferrals_item ON fsrs_deferrals (learner_id, course_digest, item_id, observed_at);
