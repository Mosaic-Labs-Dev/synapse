-- The source tier of a past-paper part, for stretch practice (ADR-0157).
-- 'A' is the course's own material: past, specimen and mock papers, examiner
-- reports and teacher-written questions. 'B' is a reading-list textbook or any
-- other source. Parts already stored come from uploaded past papers, so they
-- are 'A'. A part with no known source is never stored as a stretch source.
ALTER TABLE paper_parts ADD COLUMN source_tier TEXT NOT NULL DEFAULT 'A'
  CHECK (source_tier IN ('A', 'B'));
