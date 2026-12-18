# ADR-0154: Copy each built course into the database under its name

- **Status:** Proposed
- **Date:** 2026-12-18
- **Deciders:** vishnu72-dev
- **Supersedes:** None. Settles the transition question in [#233](https://github.com/Mosaic-Labs-Dev/vanilla/issues/233) for [#417](https://github.com/Mosaic-Labs-Dev/vanilla/issues/417).
- **Superseded by:** None
- **Parameters:** None

## Context

The web upload and the chat build save each course as a JSON file named after the course, and every reader (practice, study, review) reads that file. The SQLite map store ([ADR-0088](0088-initial-sqlite-map.md)) had no writer, and it allowed only one course per learner, while the chat app keeps several courses ([#686](https://github.com/Mosaic-Labs-Dev/vanilla/issues/686)). [#233](https://github.com/Mosaic-Labs-Dev/vanilla/issues/233) asked which store the apps should read while storage moves.

## Decision

1. The course file stays the source every reader uses. Readers move to the store in a separate change ([#61](https://github.com/Mosaic-Labs-Dev/vanilla/issues/61)).
2. When a course is saved, the same course is also written to the map store, for the local learner, under the course's name (`initialCourse(dir, name, courseCopy(db, name))`). The web upload uses the name `dev`, and the chat build uses the course name the learner chose.
3. Migration 0077 adds `courses.name` and makes a course unique per learner and name. Courses saved earlier have the empty name.
4. The file is written first. A failed database copy is logged and never undoes the file. A second course with the same name is refused by the store, as the file already is.

## Alternatives

- **Read the store first and fall back to the file:** this would make two sources live at once before the readers are tested against the store.
- **One learner row per course:** this splits a student's history across learners, against [ADR-0006](0006-per-student-data-only.md) and the shared learner record.

## Consequences

- Courses built from now on exist in both places, so the readers can switch without rebuilding a course.
- Review answers saved to the file after the build (ADR-0151, ADR-0044) are not copied yet. Moving the readers has to bring them across.

## Rollback

Stop passing `courseCopy`, so only the file is written. Migration 0077 and any copied rows stay in place (ADR-0148). Nothing reads them.
