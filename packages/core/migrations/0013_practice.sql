-- Each presentation has a private token (id) and one session. Position is
-- the replay order within this course, even for equal UTC timestamps.
CREATE TABLE practice_questions (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  course_digest TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  session_id TEXT NOT NULL UNIQUE,
  question_id TEXT NOT NULL UNIQUE,
  rubric_part_id TEXT NOT NULL,
  spec_digest TEXT NOT NULL,
  answer_id TEXT UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, course_digest, position),
  FOREIGN KEY (learner_id, session_id) REFERENCES sessions (learner_id, id) ON DELETE CASCADE,
  FOREIGN KEY (learner_id, question_id, rubric_part_id)
    REFERENCES rubric_parts (learner_id, question_id, id) ON DELETE CASCADE,
  FOREIGN KEY (learner_id, question_id, answer_id)
    REFERENCES answers (learner_id, question_id, id) ON DELETE CASCADE,
  FOREIGN KEY (learner_id, answer_id, rubric_part_id)
    REFERENCES answer_part_marks (learner_id, answer_id, rubric_part_id) ON DELETE CASCADE
) STRICT;

CREATE UNIQUE INDEX pending_practice ON practice_questions (learner_id, course_digest)
  WHERE answer_id IS NULL;
