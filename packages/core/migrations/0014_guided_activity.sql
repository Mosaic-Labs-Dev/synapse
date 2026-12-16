-- Keep the private key and the original choice stem separate from the
-- numbered prompt in the chat log. Older free-text turns need no extra row.
CREATE UNIQUE INDEX practice_questions_learner_id ON practice_questions (learner_id, id);

CREATE TABLE guided_activities (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  practice_id TEXT NOT NULL UNIQUE,
  choice_stem TEXT,
  correct_option INTEGER CHECK (correct_option >= 0),
  activity TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK ((choice_stem IS NULL) = (correct_option IS NULL)),
  CHECK (correct_option IS NOT NULL OR activity IS NOT NULL),
  FOREIGN KEY (learner_id, practice_id) REFERENCES practice_questions (learner_id, id) ON DELETE CASCADE
) STRICT;
