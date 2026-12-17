-- When an imported practice answer was given (ADR-0145). NULL for answers
-- given in the app, whose answer row's created_at is the time answered.
ALTER TABLE practice_questions ADD COLUMN answered_at TEXT;
