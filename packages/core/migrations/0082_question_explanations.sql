-- The Explain action on a practice question (#147, ADR-0160). One row says that
-- the learner asked for an explanation of a question's topic, when it was
-- shown, and how the learner left it: by answering the question (helped) or by
-- moving on without answering (a skip). A skip is never a zero score.
-- moved_on_at is NULL when the time on the explanation is not known (the
-- explanation was shown in a host chat, or the learner answered from it):
-- never zero and never "not read". outcome is NULL while the question waits.
-- Never edit this file once merged: add a new numbered migration instead.

CREATE TABLE question_explanations (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  course_digest TEXT NOT NULL,
  question_id TEXT NOT NULL,
  -- The topic the question tests. A skip says something about this topic only.
  item_id TEXT NOT NULL,
  -- Words in the explanation shown, so a reading rate can be read later.
  word_count INTEGER NOT NULL CHECK (word_count >= 0),
  shown_at TEXT NOT NULL,
  moved_on_at TEXT,
  outcome TEXT CHECK (outcome IN ('skipped', 'answered')),
  answer_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK ((outcome = 'answered') = (answer_id IS NOT NULL)),
  CHECK (moved_on_at IS NULL OR outcome = 'skipped'),
  CHECK (moved_on_at IS NULL OR moved_on_at >= shown_at),
  UNIQUE (learner_id, question_id),
  FOREIGN KEY (learner_id, question_id) REFERENCES questions (learner_id, id) ON DELETE CASCADE,
  FOREIGN KEY (learner_id, question_id, answer_id)
    REFERENCES answers (learner_id, question_id, id) ON DELETE CASCADE
) STRICT;
