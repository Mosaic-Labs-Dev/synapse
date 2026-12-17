-- A rubric part of a numerical question can carry the rule code marks it by
-- (ADR-0099, #750). The rule is stored as JSON and read back with
-- NumericalRule. Parts without a rule, and every part of another answer type,
-- keep NULL.
ALTER TABLE rubric_parts ADD COLUMN numerical TEXT;
-- Never edit this file once merged: add a new numbered migration.
