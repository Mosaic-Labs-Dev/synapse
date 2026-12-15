-- First tables of the store (ADR-0069). Only what the chat tutor tools need
-- so far; the rest of the ADR-0069 schema arrives with the code that uses it.
-- Never edit this file once merged: add a new numbered migration instead.

CREATE TABLE learners (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;

-- Questions shown to the learner. Chat questions have no rubric or items yet.
CREATE TABLE questions (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  format TEXT NOT NULL,
  prompt TEXT NOT NULL,
  source TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;
CREATE INDEX questions_learner_created ON questions (learner_id, created_at);

-- The learner's answers. Marks and timing come later, with marking (#6).
CREATE TABLE answers (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  response TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;
CREATE INDEX answers_learner_created ON answers (learner_id, created_at);

-- Free-text tutor notes on the learner, optionally about one item.
CREATE TABLE notes (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  item_id TEXT,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;
CREATE INDEX notes_learner_created ON notes (learner_id, created_at);
