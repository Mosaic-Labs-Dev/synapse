-- A past-paper part the model first left without a primary item gets one
-- guessed item for the student to review (#539). 1 marks that guess until the
-- student keeps or changes it; rows written before this migration are 0.
ALTER TABLE paper_parts ADD COLUMN primary_guessed INTEGER NOT NULL DEFAULT 0
  CHECK (primary_guessed IN (0, 1));
-- Never edit this file once merged: add a new numbered migration.
