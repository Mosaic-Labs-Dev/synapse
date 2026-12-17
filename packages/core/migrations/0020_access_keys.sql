-- Private access keys for a self-hosted server (ADR-0062, ADR-0068, ADR-0126).
-- One key per student. Only a SHA-256 digest of each key is stored, so the
-- database alone can't be used to call the server. A revoked key keeps its
-- row with `revoked_at` set, so a learner who was ever given a key is never
-- mistaken for the local stdio learner. Deleting the learner deletes their
-- keys. Never edit this file once merged.
CREATE TABLE access_keys (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  key_sha256 TEXT NOT NULL UNIQUE CHECK (length(key_sha256) = 64),
  revoked_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;
CREATE INDEX access_keys_learner ON access_keys (learner_id);
