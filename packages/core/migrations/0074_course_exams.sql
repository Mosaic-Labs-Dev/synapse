-- Named exams for a course, so one course can count towards several exams
-- (ADR-0056). The latest row per name counts; earlier rows stay as history.
-- importance is NULL when the learner gave none, so the C45 default applies.
CREATE TABLE course_exams (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  course_digest TEXT NOT NULL,
  name TEXT NOT NULL,
  exam_date TEXT NOT NULL,
  importance REAL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;
CREATE INDEX course_exams_learner_course ON course_exams (learner_id, course_digest, name, created_at);
