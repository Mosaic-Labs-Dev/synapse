# ADR-0002: Core loop with a mandatory Feynman explain-back gate

- **Status:** Superseded by [ADR-0004](0004-evidence-based-methods.md)
- **Date:** Before 2026-12-15 (recorded on 2026-12-15 so the history is visible)
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** [ADR-0004](0004-evidence-based-methods.md)
- **Parameters:** None

## Context

The first working idea for a tutoring session, written into the early `CLAUDE.md`, was: ask a question before showing the content (a pre-question), reveal the content, then make the student explain it back in their own words before they can move on. Interleaving and spaced review came after. The design principle was that every feature makes the student produce something.

## Decision

Each concept would pass a **Feynman gate**: the student explains it back, and the tutor judges whether the explanation is good enough before unlocking the next concept.

## Alternatives considered

None were written down at the time.

## Consequences

- Producing an explanation is effortful and makes gaps visible.
- A hard gate blocks progress on every concept, including easy facts where an explanation adds little. It also depends on an AI judging free-text explanations, which is the least reliable part of the system (see [ADR-0010](0010-student-model-irt.md)).

**Why it was superseded:** when we set the objective as exam-day marks per minute ([ADR-0003](0003-objective-exam-marks-per-minute.md)), a mandatory gate on every item no longer fit. Self-explanation has good evidence behind it, so it stays, but as one tool the selector can choose, not a gate. See [ADR-0004](0004-evidence-based-methods.md).

## Sources

- Bisra, Liu, Nesbit, Salimi & Winne (2018). Inducing self-explanation: a meta-analysis. *Educational Psychology Review*, 30, 703–725. https://doi.org/10.1007/s10648-018-9434-x (69 effect sizes, overall g = 0.55)
- "Feynman technique" as a name is a popular label, not a research term. Team judgement, no source.
