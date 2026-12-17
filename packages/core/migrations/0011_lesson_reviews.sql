-- Reviews of generated text lessons against their item's source (#404).
-- verdict is the reviewer's; problems is its JSON array of {claim, reason},
-- empty for a supported lesson. A dropped lesson is never shown, so this row
-- is the only record of why.
-- Never edit this file once merged: add a new numbered migration instead.

CREATE TABLE lesson_reviews (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  verdict TEXT NOT NULL CHECK (verdict IN ('supported', 'unsupported')),
  problems TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;

CREATE INDEX lesson_reviews_learner_item ON lesson_reviews (learner_id, item_id);
