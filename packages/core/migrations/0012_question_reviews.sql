-- Private content checks, separate from displayed questions (ADR-0131).
-- An empty array of reasons records a pass.
CREATE TABLE question_reviews (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  format TEXT NOT NULL,
  item_ids TEXT NOT NULL,
  reasons TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;
CREATE INDEX question_reviews_learner_created ON question_reviews (learner_id, created_at);
