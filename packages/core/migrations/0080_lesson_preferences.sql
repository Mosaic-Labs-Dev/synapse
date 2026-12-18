-- How rich the learner wants lessons to be (ADR-0033). One row per learner.
-- `source` tells a choice the learner made ('chosen') from the fallback used
-- when they skipped the question ('default', C75), so a later explicit choice,
-- or an explicit Quick, is never mistaken for a fallback.
CREATE TABLE lesson_preferences (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL UNIQUE REFERENCES learners(id) ON DELETE CASCADE,
  richness TEXT NOT NULL CHECK (richness IN ('quick', 'visual', 'full')),
  source TEXT NOT NULL CHECK (source IN ('chosen', 'default')),
  -- The exam date given on first open (ADR-0045), kept here because the
  -- learner record file does not exist until a course has been uploaded.
  -- Absent when the learner gave none.
  exam_date TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;
