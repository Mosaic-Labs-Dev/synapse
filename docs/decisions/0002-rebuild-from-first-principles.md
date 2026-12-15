# ADR-0002: Rebuild the design from first principles

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

Earlier project notes held a working design for the tutor: a session loop, teaching methods and design principles. Those ideas were never tested against a clear objective or written up with sources.

## Decision

We drop the earlier designs and notes, and rebuild the design from first principles. Nothing is carried over from them. Every part of the design must come from a decision recorded here, starting with the objective ([ADR-0003](0003-objective-exam-marks-per-minute.md)) and the evidence on how people learn ([ADR-0004](0004-evidence-based-methods.md)).

## Alternatives considered

- **Patch the earlier design:** quicker, but would keep choices whose reasons nobody wrote down.

## Consequences

- Anything in the repo that came from the earlier notes is removed or marked "to be reworked" (see `CLAUDE.md`).
- An earlier idea can come back only through a new ADR with its own reasoning and sources.

## Sources

- Team judgement, no source.
