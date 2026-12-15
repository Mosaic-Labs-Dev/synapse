# ADR-0005: Optimise for students coming back, not session length

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [B5](../parameters.md#b5), [C15](../parameters.md#c15)

## Context

Spacing ([ADR-0004](0004-evidence-based-methods.md)) only works if the student returns on later days. A long session that ends in frustration makes the next one less likely. Time on app is also the metric most likely to pull a product away from learning.

## Decision

We optimise for **students coming back**, not for how long a session lasts:

- Sessions are short by default.
- A session ends on a win where possible (a question the student is likely to get right).
- The session ends when fatigue sets in, judged from the student's own drop in accuracy and speed ([B5](../parameters.md#b5)), rather than at a fixed length.

## Alternatives considered

- **Maximise session length or streaks:** easy to measure, but rewards time spent rather than marks gained, and conflicts with [ADR-0003](0003-objective-exam-marks-per-minute.md).
- **Fixed session length:** simple, but ignores how tired this student is today.

## Consequences

- We need a fatigue signal per student, which starts as a guess.
- "Short" needs a starting value ([C15](../parameters.md#c15)) until we can learn it.
- Ending on a win means sometimes choosing an easier item than the objective would pick in isolation. That trade-off is deliberate.

## Sources

- Kahneman, Fredrickson, Schreiber & Redelmeier (1993). When more pain is preferred to less: adding a better end. *Psychological Science*, 4(6), 401–405. https://doi.org/10.1111/j.1467-9280.1993.tb00589.x (people judge an experience largely by its peak and its end; that this carries over to study sessions and return rates is **unverified**)
- That optimising for return beats optimising for session length in a study app: team judgement, **unverified**. A good candidate for measuring once we have users.
