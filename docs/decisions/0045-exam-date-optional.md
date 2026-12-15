# ADR-0045: The exam date is optional

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

The objective ([ADR-0003](0003-objective-exam-marks-per-minute.md)) is marks on the exam date, and the calendar plans to it ([ADR-0008](0008-architecture-map-loop-calendar.md)). Not every student has an exam date when they start, or wants to give one.

## Decision

The student **may** enter an exam or goal date, but it is **not required**. What the system optimises without one is [ADR-0046](0046-no-exam-date-long-term-retention.md) (Proposed).

## Alternatives considered

- **Require an exam date:** keeps the objective simple, but blocks students who are studying without a fixed exam, or who don't know the date yet.

## Consequences

- The objective needs a default target when there is no date.
- Adding a date later must re-plan the calendar.

## Sources

- Team judgement, no source.
