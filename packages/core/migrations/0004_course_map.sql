-- A first course is published in one savepoint (ADR-0088). Keep the
-- extractor's keys for references. UUIDv7 identifies each stored row.
-- 0003 is reserved for the learner record. No table here depends on it.
CREATE TABLE courses (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  academic_year TEXT,
  exam_format TEXT,
  syllabus_source TEXT NOT NULL CHECK (syllabus_source IN ('uploaded', 'inferred', 'found-online')),
  syllabus_file TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, id)
) STRICT;

-- A15. A later migration can lift the initial write constraint separately.
CREATE UNIQUE INDEX initial_course ON courses (learner_id);

CREATE TABLE source_files (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL,
  course_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  file_name TEXT NOT NULL,
  kind TEXT NOT NULL,
  number INTEGER,
  year INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, course_id, position),
  UNIQUE (learner_id, course_id, file_name),
  FOREIGN KEY (learner_id, course_id) REFERENCES courses (learner_id, id) ON DELETE CASCADE
) STRICT;

CREATE TABLE topics (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL,
  course_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  topic_key TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  lectures TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, course_id, position),
  UNIQUE (learner_id, course_id, topic_key),
  FOREIGN KEY (learner_id, course_id) REFERENCES courses (learner_id, id) ON DELETE CASCADE
) STRICT;

CREATE TABLE items (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL,
  course_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  item_key TEXT NOT NULL,
  label TEXT NOT NULL,
  topic_key TEXT,
  subtopic TEXT,
  source_quote TEXT,
  source_file TEXT,
  source_pages TEXT,
  example_question TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, course_id, position),
  CHECK ((source_file IS NULL) = (source_pages IS NULL)),
  UNIQUE (learner_id, course_id, item_key),
  FOREIGN KEY (learner_id, course_id) REFERENCES courses (learner_id, id) ON DELETE CASCADE,
  FOREIGN KEY (learner_id, course_id, topic_key)
    REFERENCES topics (learner_id, course_id, topic_key),
  FOREIGN KEY (learner_id, course_id, source_file)
    REFERENCES source_files (learner_id, course_id, file_name)
) STRICT;

CREATE TABLE item_links (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL,
  course_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  from_key TEXT NOT NULL,
  to_key TEXT NOT NULL,
  confidence REAL NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  source TEXT NOT NULL CHECK (source IN ('stated', 'inferred')),
  any_of_group TEXT,
  ambiguous INTEGER CHECK (ambiguous IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, course_id, position),
  CHECK (from_key <> to_key),
  UNIQUE (learner_id, course_id, from_key, to_key),
  FOREIGN KEY (learner_id, course_id) REFERENCES courses (learner_id, id) ON DELETE CASCADE,
  FOREIGN KEY (learner_id, course_id, from_key)
    REFERENCES items (learner_id, course_id, item_key),
  FOREIGN KEY (learner_id, course_id, to_key)
    REFERENCES items (learner_id, course_id, item_key)
) STRICT;

-- Co-taught items have no direction. Preserve group order and member order.
CREATE TABLE learn_together_members (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL,
  course_id TEXT NOT NULL,
  group_position INTEGER NOT NULL CHECK (group_position >= 0),
  member_position INTEGER NOT NULL CHECK (member_position >= 0),
  item_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, course_id, group_position, item_key),
  UNIQUE (learner_id, course_id, group_position, member_position),
  FOREIGN KEY (learner_id, course_id) REFERENCES courses (learner_id, id) ON DELETE CASCADE,
  FOREIGN KEY (learner_id, course_id, item_key)
    REFERENCES items (learner_id, course_id, item_key)
) STRICT;

-- Only the snapshot of the removed item is read whole, for undo (ADR-0018).
CREATE TABLE item_merges (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL,
  course_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  merged_key TEXT NOT NULL,
  survivor_key TEXT NOT NULL,
  pass TEXT NOT NULL CHECK (pass IN ('exact-label', 'llm-judge')),
  reason TEXT NOT NULL,
  original_item TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, course_id, position),
  UNIQUE (learner_id, course_id, merged_key),
  FOREIGN KEY (learner_id, course_id) REFERENCES courses (learner_id, id) ON DELETE CASCADE,
  FOREIGN KEY (learner_id, course_id, survivor_key)
    REFERENCES items (learner_id, course_id, item_key)
) STRICT;

CREATE TABLE link_checks (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL,
  course_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  message TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, course_id, position),
  FOREIGN KEY (learner_id, course_id) REFERENCES courses (learner_id, id) ON DELETE CASCADE
) STRICT;

CREATE TABLE papers (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL,
  course_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  file_name TEXT NOT NULL,
  sections TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, course_id, position),
  UNIQUE (learner_id, course_id, file_name),
  FOREIGN KEY (learner_id, course_id) REFERENCES courses (learner_id, id) ON DELETE CASCADE,
  FOREIGN KEY (learner_id, course_id, file_name)
    REFERENCES source_files (learner_id, course_id, file_name)
) STRICT;

-- The share is conditional on answering the question. A part key can recur across papers.
CREATE TABLE paper_parts (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL,
  course_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  part_key TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position >= 0),
  question TEXT NOT NULL,
  label TEXT NOT NULL,
  body TEXT NOT NULL,
  share REAL NOT NULL CHECK (share BETWEEN 0 AND 1),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, course_id, file_name, part_key),
  UNIQUE (learner_id, course_id, file_name, position),
  FOREIGN KEY (learner_id, course_id) REFERENCES courses (learner_id, id) ON DELETE CASCADE,
  FOREIGN KEY (learner_id, course_id, file_name)
    REFERENCES papers (learner_id, course_id, file_name)
) STRICT;

CREATE TABLE paper_part_items (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL,
  course_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  part_key TEXT NOT NULL,
  item_key TEXT NOT NULL,
  is_primary INTEGER NOT NULL CHECK (is_primary IN (0, 1)),
  position INTEGER NOT NULL CHECK (position >= 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (learner_id, course_id, file_name, part_key, item_key),
  UNIQUE (learner_id, course_id, file_name, part_key, is_primary, position),
  FOREIGN KEY (learner_id, course_id) REFERENCES courses (learner_id, id) ON DELETE CASCADE,
  FOREIGN KEY (learner_id, course_id, file_name, part_key)
    REFERENCES paper_parts (learner_id, course_id, file_name, part_key),
  FOREIGN KEY (learner_id, course_id, item_key)
    REFERENCES items (learner_id, course_id, item_key)
) STRICT;
