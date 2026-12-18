-- Contested marks (#146). A row says the learner thinks an answer was marked
-- wrong. It covers the whole answer, not one rubric part (ADR-0039; see the
-- decision review #715). The answer and its part marks are never changed:
-- what a contest does to the student model is open research (#489).
-- reason is the learner's own words, or NULL when they gave none.
-- Never edit this file once merged: add a new numbered migration instead.

CREATE TABLE contested_marks (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL,
  answer_id TEXT NOT NULL,
  reason TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, answer_id),
  FOREIGN KEY (learner_id, question_id, answer_id)
    REFERENCES answers (learner_id, question_id, id) ON DELETE CASCADE
) STRICT;
