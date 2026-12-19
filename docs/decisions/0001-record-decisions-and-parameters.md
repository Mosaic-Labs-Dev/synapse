# ADR-0001: Record decisions as ADRs and values in a parameter register

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

Vanilla is open source. Its design makes many choices, and many of its numbers are not yet learned from data. A newcomer should be able to see why each choice was made, where the evidence came from, and how the design got from one choice to the next, without reading chat logs or asking an AI to summarise them. One long log file does not do that.

## Decision

We will keep two kinds of record in `docs/`:

1. **Architecture Decision Records (ADRs)** in `docs/decisions/`, one short file per decision, using [the template](0000-template.md). An ADR is never rewritten to change its decision. To change one, write a new ADR that supersedes it and update the old one's status. The [index](README.md) reads as a story, from first principles to the current design.
2. **A parameter register** in [`docs/parameters.md`](../parameters.md): one row for every value in the system, saying whether it is fixed by logic, a default learned per student, or a hard-coded guess, and how it could become data-driven.

Our aim is for values to emerge from data. Where that is not possible yet, the register says so plainly.

Any PR that makes a new design decision, or adds or changes a hard-coded value, adds or updates an ADR or a register row in the same PR. Anyone can challenge a decision with the **Decision review** issue form.

## Alternatives considered

- **A single design log:** easy to append to, hard to read. A reader can't tell which entries still hold.
- **Comments in code only:** the code does not exist yet, and comments don't explain the alternatives we rejected.
- **Wiki pages:** they live outside the repo, so they aren't reviewed in PRs and drift from the code.

## Consequences

- Every design PR gets a little longer, but reviewers can check reasoning, not just code.
- The register shows where the system is most likely to be confidently wrong: the hard-coded guesses. Those are the values to log and hand-check in testing.
- ADRs can go stale if people skip the rule, so reviewers should ask "does this need an ADR or a register row?"

## Sources

- Michael Nygard, "Documenting Architecture Decisions" (2011): https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions
- ADR templates and practice: https://adr.github.io/
