-- Text of each page of a learner's source file (#707), so the lesson review
-- can quote the cited pages after the original files are gone (ADR-0103).
-- Course material, so it stays in this learner's local store only (ADR-0006).
-- page counts from 1, as in an item's source pointer. Pages with no text are
-- not stored. Rows go when their source file or course goes.
-- Never edit this file once merged: add a new numbered migration instead.

CREATE TABLE source_page_texts (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL,
  course_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  page INTEGER NOT NULL CHECK (page >= 1),
  text TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, course_id, file_name, page),
  FOREIGN KEY (learner_id, course_id, file_name)
    REFERENCES source_files (learner_id, course_id, file_name) ON DELETE CASCADE
) STRICT;
