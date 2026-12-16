-- A17 / ADR-0092. The displayed prompt remains on its original question.
-- A receipt can refer only to a question from the same learner (0002).
CREATE TABLE chat_requests (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  request_digest TEXT NOT NULL,
  payload_digest TEXT NOT NULL,
  question_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, request_digest),
  FOREIGN KEY (learner_id, question_id) REFERENCES questions (learner_id, id) ON DELETE CASCADE
) STRICT;
