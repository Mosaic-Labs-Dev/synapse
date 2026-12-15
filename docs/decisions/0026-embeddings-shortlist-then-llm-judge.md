# ADR-0026: Embeddings shortlist candidates; the LLM judges

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C8](../parameters.md#c8)

## Context

Merging ([ADR-0018](0018-merge-cautiously.md)) needs to find existing items close to a new one. Embeddings (vectors for text) find close texts cheaply, but they confuse "related" with "the same": "price elasticity of demand" and "price elasticity of supply" sit close together but are different items.

## Decision (proposed)

Two steps:
1. A **small open-source embedding model on our server shortlists** nearby items ([C8](../parameters.md#c8)). Chat plans don't expose embeddings, so we run it ourselves; the cost is small.
2. The **LLM judges each pair** as **same**, **similar** or **different**. Only "same" merges; "similar" stays as two separate, unlinked items, since "similar to" links were dropped for v1 ([ADR-0019](0019-similar-to-edges.md), Rejected).

Other uses of the same embeddings:
- **Tagging questions to items:** shortlist the items a question is closest to, including prerequisites and similar items it may also cover, then the LLM confirms which ones it actually needs. An answer then updates every confirmed item.
- **Finding source passages:** pull the student's own lecture slides when teaching or giving feedback, so explanations use their course's wording.
- **Interleaving:** items with close vectors are the ones students mix up, so they are good pairs to practise side by side.
- **Avoiding repeat questions:** spot new questions that nearly duplicate ones already seen.
- **Imported chat history:** match past conversations to items ([ADR-0013](0013-imported-context-weak-prior.md)).

## Alternatives considered

- **Embeddings alone decide merges:** cheap, but over-merges related items.
- **LLM compares every pair:** accurate, but far too many calls.

## Consequences

- One small model to host and version. Changing it means re-embedding every item.

## Sources

- Reimers & Gurevych (2019). Sentence-BERT: sentence embeddings using Siamese BERT-networks. https://arxiv.org/abs/1908.10084
- Izgorodin (2026). Merge without measure. https://arxiv.org/abs/2612.15556
- Birnbaum, Kornell, Bjork & Bjork (2013). Why interleaving enhances inductive learning: the roles of discrimination and retrieval. *Memory & Cognition*, 41(3), 392–402. https://doi.org/10.3758/s13421-012-0272-7 (interleaving helps most where items are easily confused)
- That LLMs judge "same or different" better than they judge prerequisites: **unverified**.
