-- Time on feedback after an answer (B18, ADR-0065): raw milliseconds from the
-- feedback first being shown to the learner choosing to continue, measured on
-- a monotonic clock. NULL when it can't be observed, such as in a plain-text
-- chat client. Recorded for every answer, right or wrong.
ALTER TABLE answers ADD COLUMN feedback_time_ms INTEGER CHECK (feedback_time_ms IS NULL OR feedback_time_ms >= 0);
