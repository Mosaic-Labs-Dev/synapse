-- A lesson is not a question, attempt or review. Its ID is the one-use
-- continuation. Replace this row atomically with the next lesson or test.
CREATE TABLE pending_lessons (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  course_digest TEXT NOT NULL,
  study INTEGER NOT NULL CHECK (study IN (0, 1)),
  answer_count INTEGER NOT NULL CHECK (answer_count >= 0),
  item_id TEXT NOT NULL,
  activity TEXT NOT NULL,
  lesson_digest TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, course_digest)
) STRICT;
