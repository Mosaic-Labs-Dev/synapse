# ADR-0020: Students do not edit the map

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

Letting students correct the map ("these two are the same", "this doesn't need that") could improve its accuracy.

## Decision

Students **do not edit the map**. Fixing links one by one is too much work to ask of a student, and it should not be part of studying. A **read-only visualisation** of the map may come later.

## Alternatives considered

- **Editable map:** better accuracy, but adds friction and assumes students know the right structure.
- **Editing by typing to the chatbot:** less friction, but still asks students to do the system's job.

## Consequences

- Map errors are corrected only by the student's answers ([ADR-0009](0009-map-prerequisite-web.md)).
- Log all map changes so a visualisation, or editing, can be added later.

## Sources

- Team judgement, no source.
