# ADR-0029: Build by iterating from a thin end-to-end loop

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

These records describe a lot of design, much of it untested. A design that makes sense on paper can still be useless in practice: a lesson from an earlier hackathon, where a product built from research papers turned out not to help anyone. The team has three people and plenty of model credits, so effort is not the constraint. Feedback is.

## Decision

- Build a **thin end-to-end loop first**: upload, map, question, answer, update, working together even if crude, as early as possible.
- Then **test it on real use and iterate**. Widen it from what testing shows.
- **No scope cut.** The design here is a framework, and we expect parts of it to change through testing. When they do, write a new ADR.
- The bottleneck is turning test findings into issues someone can pick up, so make that fast.

## Alternatives considered

- **Build the full design upfront:** risks building something coherent but useless.
- **Cut scope to a minimal version:** unnecessary with this team and budget; the order of work matters more than the limit.

## Consequences

- Many ADRs will be superseded quickly. That is expected, and the ADR process ([ADR-0001](0001-record-decisions-and-parameters.md)) is how we keep track.
- We need a fast way to log playtest findings as issues.

## Sources

- Team judgement, no source.
