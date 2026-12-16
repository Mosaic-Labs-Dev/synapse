-- Optional date in the current LearnerRecord (ADR-0045, ADR-0082).
ALTER TABLE learners ADD COLUMN exam_date TEXT;

-- As in rubric_parts, item_id is the core ItemId until #148.
CREATE TABLE item_abilities (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  mean REAL NOT NULL,
  uncertainty REAL NOT NULL CHECK (uncertainty >= 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, item_id)
) STRICT;

CREATE TABLE fsrs_states (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  stability REAL NOT NULL CHECK (stability >= 0),
  difficulty REAL NOT NULL CHECK (difficulty BETWEEN 1 AND 10),
  last_review TEXT,
  due TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, item_id)
) STRICT;

-- Overrides can be numbers, lists or structured values, always read whole.
CREATE TABLE tunable_overrides (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  tunable_id TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('manual', 'learned')),
  value_json TEXT NOT NULL,
  set_at TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, tunable_id, source)
) STRICT;
