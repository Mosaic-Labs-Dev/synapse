-- Per-step retrieval evidence (#244, ADR-0159). One row says what a marked
-- step (one rubric part of one answer) showed about the learner's retrieval:
-- recalled, slip (knew it, made an error), recall failure, or unknown. It also
-- keeps whether help came before the step, any guess signal with its origin,
-- the step the learner's wrong value was carried from, and why the FSRS review
-- grade was withheld. Never derived from free-text feedback.
-- A missing row is a legacy answer and reads as unknown, never as a failure.
-- NULL help and guess columns mean "not known", never "no help" or "no guess".
-- Never edit this file once merged: add a new numbered migration instead.

CREATE TABLE answer_step_evidence (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL,
  answer_id TEXT NOT NULL,
  rubric_part_id TEXT NOT NULL,
  retrieval_verdict TEXT NOT NULL
    CHECK (retrieval_verdict IN ('recalled', 'slip', 'recall-failure', 'unknown')),
  verdict_source TEXT NOT NULL CHECK (verdict_source IN ('marker', 'code')),
  helped INTEGER CHECK (helped IN (0, 1)),
  help_origin TEXT CHECK (help_origin IN ('hint', 'lesson')),
  guessed INTEGER CHECK (guessed IN (0, 1)),
  guess_origin TEXT CHECK (guess_origin IN ('learner', 'marker', 'response-time', 'answer')),
  -- The earlier step whose wrong value this step used correctly.
  carried_from_rubric_part_id TEXT,
  deferral_reason TEXT CHECK (deferral_reason IN
    ('no-retrieval-evidence', 'help-unknown', 'assisted-success', 'guessed-response', 'slip')),
  rule_version TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (help_origin IS NULL OR helped = 1),
  CHECK ((guessed IS NULL) = (guess_origin IS NULL)),
  CHECK (carried_from_rubric_part_id IS NULL OR
    (retrieval_verdict = 'recalled' AND carried_from_rubric_part_id <> rubric_part_id)),
  UNIQUE (learner_id, answer_id, rubric_part_id),
  FOREIGN KEY (learner_id, question_id, answer_id)
    REFERENCES answers (learner_id, question_id, id) ON DELETE CASCADE,
  FOREIGN KEY (learner_id, answer_id, rubric_part_id)
    REFERENCES answer_part_marks (learner_id, answer_id, rubric_part_id) ON DELETE CASCADE,
  FOREIGN KEY (learner_id, answer_id, carried_from_rubric_part_id)
    REFERENCES answer_part_marks (learner_id, answer_id, rubric_part_id) ON DELETE CASCADE
) STRICT;
