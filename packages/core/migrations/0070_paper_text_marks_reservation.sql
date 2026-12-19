-- What isomorphs and style examples need from each past paper (#402).
-- full_text is the part's own wording, cut from the page text, or NULL when it
-- could not be found exactly. printed_marks is NULL when none are printed.
-- Rows written before this migration have both NULL.
ALTER TABLE paper_parts ADD COLUMN full_text TEXT;
ALTER TABLE paper_parts ADD COLUMN printed_marks REAL
  CHECK (printed_marks IS NULL OR printed_marks >= 0);

-- "Save for timed conditions" (ADR-0044, ADR-0069): 1 saved, 0 direct practice
-- allowed, NULL not chosen yet. Neither choice is preselected (C30), and parts
-- of a paper with no choice are withheld from practice like reserved ones.
ALTER TABLE source_files ADD COLUMN timed_reserved INTEGER
  CHECK (timed_reserved IS NULL OR timed_reserved IN (0, 1));
-- Never edit this file once merged: add a new numbered migration.
