# ADR-0019: "Similar to" edges, and merging later when items behave as one

- **Status:** Rejected for v1 (2026-12-15)
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [B8](../parameters.md#b8)

## Context

Cautious merging ([ADR-0018](0018-merge-cautiously.md)) leaves near-duplicates. They are not prerequisites of each other, so the prerequisite web has no way to say they are close.

## Decision

**Rejected for v1.** The map has prerequisite links and "learn together" links ([ADR-0050](0050-extraction-pipeline.md)) only. Near-duplicates the judge calls "similar" stay as two separate, unlinked items. We may revisit this if students' answers show unlinked items consistently moving together. The proposal is kept below for reference.

### What was proposed

- Add a **"similar to"** edge type, set when the judge says two items are similar but not the same ([ADR-0026](0026-embeddings-shortlist-then-llm-judge.md)).
- If the student's answers show two similar items **behave as one** (they are always right or wrong together), merge them later.
- **Understanding transfers between similar items.** Someone who understands price elasticity of demand is more likely to understand price elasticity of supply. So:
  - an answer gives a **full update** to the items the question is tagged with;
  - it gives a **weak nudge** to the starting estimate of their "similar to" items, whose **uncertainty stays high** so their own answers quickly take over;
  - the **nudge strength is learned per student** ([B8](../parameters.md#b8)), from how well one similar item predicts the other for them.
- Similar items can also be **confused** with each other, so similar pairs are good candidates for interleaving ([ADR-0026](0026-embeddings-shortlist-then-llm-judge.md)).

## Alternatives considered

- **Leave near-duplicates unlinked (chosen for v1):** progress on one tells us nothing about the other, but the topic layer ([ADR-0010](0010-student-model-irt.md)) already shares some information between items in the same topic, which covers much of what the nudge was for.
- **Add the "similar to" link (this proposal):** rejected for v1. See the reasons below.

## Why it was rejected

- **No evidence that it helps.** That understanding transfers between similar items, and by how much, is unverified (see Sources). Its strength (B8) would be one more guess.
- **Links are the weakest part of extraction.** LLMs are better at listing concepts than linking them (Yang et al., 2024), so a second, fuzzier link type adds error where extraction is already least reliable.
- **Cost before benefit.** It is one more link type to extract, store, propagate and tune before the thin loop works ([ADR-0029](0029-iterate-from-thin-loop.md)).

## Consequences of the original proposal

- A second edge type the student model must handle.
- "Behave as one" needs a rule and a threshold, not yet set.
- Transfer and confusion pull in opposite directions: a similar pair can share understanding and still get mixed up. The model nudges estimates; the selector uses the pair for interleaving.

## Sources

- Birnbaum, Kornell, Bjork & Bjork (2013). Why interleaving enhances inductive learning: the roles of discrimination and retrieval. *Memory & Cognition*, 41(3), 392–402. https://doi.org/10.3758/s13421-012-0272-7 (similar items are easily confused)
- That understanding transfers between similar items, and how much: team judgement, **unverified**.
- Yang, Yang et al. (2024). Graphusion. https://arxiv.org/abs/2407.10794 (LLMs are better at listing concepts than linking them)
- The decision to drop it for v1: team judgement (2026-12-15), for the reasons above.
