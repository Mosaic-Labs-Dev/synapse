-- Lecture sections that produced no items (A5), kept with the course and listed
-- for review instead of refusing the course (ADR-0153, #436). coverage_checked
-- tells a map whose extraction reported its gaps (even none) apart from an
-- older map whose coverage is unknown.
ALTER TABLE courses ADD COLUMN coverage_checked INTEGER NOT NULL DEFAULT 0
  CHECK (coverage_checked IN (0, 1));

CREATE TABLE uncovered_sections (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL,
  course_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  file_name TEXT NOT NULL,
  title TEXT NOT NULL,
  first_page INTEGER NOT NULL CHECK (first_page >= 1),
  last_page INTEGER NOT NULL CHECK (last_page >= first_page),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, course_id, position),
  FOREIGN KEY (learner_id, course_id) REFERENCES courses (learner_id, id) ON DELETE CASCADE,
  FOREIGN KEY (learner_id, course_id, file_name)
    REFERENCES source_files (learner_id, course_id, file_name) ON DELETE CASCADE
) STRICT;
