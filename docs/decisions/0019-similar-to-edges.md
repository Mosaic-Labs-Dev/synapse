# ADR-0019: "Similar to" edges, and merging later when items behave as one

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [B8](../parameters.md#b8)

## Context

Cautious merging ([ADR-0018](0018-merge-cautiously.md)) leaves near-duplicates. They are not prerequisites of each other, so the prerequisite web has no way to say they are close.

## Decision (proposed)

- Add a **"similar to"** edge type, set when the judge says two items are similar but not the same ([ADR-0026](0026-embeddings-shortlist-then-llm-judge.md)).
- If the student's answers show two similar items **behave as one** (they are always right or wrong together), merge them later.
- **Understanding transfers between similar items.** Someone who understands price elasticity of demand is more likely to understand price elasticity of supply. So:
  - an answer gives a **full update** to the items the question is tagged with;
  - it gives a **weak nudge** to the starting estimate of their "similar to" items, whose **uncertainty stays high** so their own answers quickly take over;
  - the **nudge strength is learned per student** ([B8](../parameters.md#b8)), from how well one similar item predicts the other for them.
- Similar items can also be **confused** with each other, so similar pairs are good candidates for interleaving ([ADR-0026](0026-embeddings-shortlist-then-llm-judge.md)).

## Alternatives considered

- **Leave near-duplicates unlinked:** progress on one tells us nothing about the other.

## Consequences

- A second edge type the student model must handle.
- "Behave as one" needs a rule and a threshold, not yet set.
- Transfer and confusion pull in opposite directions: a similar pair can share understanding and still get mixed up. The model nudges estimates; the selector uses the pair for interleaving.

## Sources

- Birnbaum, Kornell, Bjork & Bjork (2013). Why interleaving enhances inductive learning: the roles of discrimination and retrieval. *Memory & Cognition*, 41(3), 392–402. https://doi.org/10.3758/s13421-012-0272-7 (similar items are easily confused)
- That understanding transfers between similar items, and how much: team judgement, **unverified**.
