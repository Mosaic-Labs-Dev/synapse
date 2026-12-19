-- How a practice turn came about (ADR-0147). NULL for a turn taught and asked
-- in the app; 'import' for an answer given before, outside the app;
-- 'placement' for a placement question asked without a lesson first.
ALTER TABLE practice_questions ADD COLUMN kind TEXT CHECK (kind IN ('import', 'placement'));

-- The learner chose to stop the placement test early for a course.
CREATE TABLE placement_ends (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  course_digest TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;
CREATE INDEX placement_ends_learner_course ON placement_ends (learner_id, course_digest);
