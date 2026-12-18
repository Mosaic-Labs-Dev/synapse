-- A study session in chat, for the session stop rule (ADR-0054, ADR-0060).
-- A session starts when study_next is called with nothing to save; the
-- latest row for a course is the current session. JSON columns hold the
-- rule's inputs between tool calls.
CREATE TABLE chat_study_sessions (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  course_digest TEXT NOT NULL,
  started_at TEXT NOT NULL,
  -- Answers so far, oldest first, each with what the selector predicted.
  answers TEXT NOT NULL,
  -- The selector's prediction for the question waiting now, with its token.
  pending TEXT,
  -- Reasons the learner has carried on past (stop-rule.ts StopRuleState).
  carried_on_past TEXT NOT NULL,
  -- The reason suggested after the last answer, if any.
  suggestion TEXT CHECK (suggestion IN ('below-worth-of-a-minute', 'fatigue', 'break')),
  -- The day's worth of a minute (A7) and the UTC day it was set for.
  worth REAL,
  worth_day TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;
CREATE INDEX chat_study_sessions_learner_course
  ON chat_study_sessions (learner_id, course_digest, started_at);
