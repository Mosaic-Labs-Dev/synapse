-- The learner's exam date for a course, as they gave it. The latest row
-- counts; earlier rows stay as history.
CREATE TABLE exam_dates (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  course_digest TEXT NOT NULL,
  exam_date TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;
CREATE INDEX exam_dates_learner_course ON exam_dates (learner_id, course_digest, created_at);
