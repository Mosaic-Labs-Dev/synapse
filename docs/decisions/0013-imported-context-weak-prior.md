# ADR-0013: Imported chat history is a weak prior, not evidence of mastery

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C2](../parameters.md#c2)

## Context

Synapse runs inside AI chat clients. The student may already have chats or projects about the course with their AI provider, which hint at what they have covered.

## Decision

Imported context from the AI provider's chats or projects is a **weak prior**:

- **Exposure is not mastery.** Having discussed a topic raises the starting estimate a little and lowers its uncertainty a little; it never marks an item as learned.
- Its main use is to **shorten placement** ([ADR-0012](0012-placement-diagnostic.md)).
- How much weight it gets is a hard-coded guess ([C2](../parameters.md#c2)).

## Alternatives considered

- **Ignore it:** wastes useful signal and makes placement longer.
- **Treat it as evidence of mastery:** reading or chatting about something is not the same as being able to produce it on an exam.

## Consequences

- Needs the student's permission to read their chats, and the data falls under [ADR-0006](0006-per-student-data-only.md).
- The weight can't be learned well from one student. It should be checked by comparing imported priors with placement results in testing.

## Sources

- Roediger & Karpicke (2006): restudying raised students' confidence more than their later recall, which is why exposure should count for little. https://doi.org/10.1111/j.1467-9280.2006.01693.x
- The weight itself: team judgement, no source.
