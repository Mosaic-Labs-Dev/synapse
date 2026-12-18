-- One learner can keep several courses in the map store, each under the name
-- the apps already use for it (ADR-0154, #417). Courses saved before this
-- migration get the empty name, which is the default course.
ALTER TABLE courses ADD COLUMN name TEXT NOT NULL DEFAULT '';
DROP INDEX initial_course;
CREATE UNIQUE INDEX initial_course ON courses (learner_id, name);
