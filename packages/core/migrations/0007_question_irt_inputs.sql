-- C4 is an estimate in logits. Legacy and chat rows have no estimate.
ALTER TABLE questions ADD COLUMN difficulty REAL;

-- The ordered JSON array supplies k for A1 (ADR-0069). A rendered chat
-- prompt alone has no reliable option count, so leave both inputs NULL.
ALTER TABLE questions ADD COLUMN options TEXT
  CHECK (options IS NULL OR format = 'multiple-choice')
  CHECK (format <> 'multiple-choice' OR difficulty IS NULL OR options IS NOT NULL);
