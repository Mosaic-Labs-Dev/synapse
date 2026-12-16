-- A child must belong to the same learner as its parent (ADR-0076).
CREATE UNIQUE INDEX questions_learner_id ON questions (learner_id, id);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  started_at TEXT NOT NULL,
  ended_at TEXT CHECK (ended_at >= started_at),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, id)
) STRICT;

-- SQLite requires a new table to add composite foreign keys. The runner
-- wraps the whole file in one transaction. Copy every row before switching
-- tables, so an inconsistent legacy link aborts the upgrade. Chat writes
-- omit session, timing and marking data, which remain NULL (ADR-0069).
CREATE TABLE new_answers (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL,
  response TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  session_id TEXT,
  response_time_ms REAL CHECK (response_time_ms >= 0),
  marks REAL CHECK (marks >= 0),
  marking_confidence REAL CHECK (marking_confidence BETWEEN 0 AND 1),
  guessing INTEGER CHECK (guessing IN (0, 1)),
  UNIQUE (learner_id, question_id, id),
  FOREIGN KEY (learner_id, question_id) REFERENCES questions (learner_id, id) ON DELETE CASCADE,
  FOREIGN KEY (learner_id, session_id) REFERENCES sessions (learner_id, id)
) STRICT;

INSERT INTO new_answers (id, learner_id, question_id, response, created_at, updated_at)
  SELECT id, learner_id, question_id, response, created_at, updated_at FROM answers;
DROP TABLE answers;
ALTER TABLE new_answers RENAME TO answers;
CREATE INDEX answers_learner_created ON answers (learner_id, created_at);

-- One rubric part per question and item (ADR-0039). The map tables arrive
-- separately in #148, so item_id holds the existing core ItemId for now.
CREATE TABLE rubric_parts (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  marks REAL NOT NULL CHECK (marks > 0),
  criteria TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, question_id, item_id),
  UNIQUE (learner_id, question_id, id),
  FOREIGN KEY (learner_id, question_id) REFERENCES questions (learner_id, id) ON DELETE CASCADE
) STRICT;

-- Both links include the same question_id. Even two questions testing the
-- same item cannot borrow each other's rubric parts.
CREATE TABLE answer_part_marks (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL,
  answer_id TEXT NOT NULL,
  rubric_part_id TEXT NOT NULL,
  score REAL NOT NULL CHECK (score BETWEEN 0 AND 1),
  marking_confidence REAL CHECK (marking_confidence BETWEEN 0 AND 1),
  feedback TEXT,
  misconception TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, answer_id, rubric_part_id),
  FOREIGN KEY (learner_id, question_id, answer_id)
    REFERENCES answers (learner_id, question_id, id) ON DELETE CASCADE,
  FOREIGN KEY (learner_id, question_id, rubric_part_id)
    REFERENCES rubric_parts (learner_id, question_id, id) ON DELETE CASCADE
) STRICT;
