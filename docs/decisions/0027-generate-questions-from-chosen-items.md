# ADR-0027: Generate questions from chosen items, so their tags are known

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

The Q-matrix ([ADR-0009](0009-map-prerequisite-web.md)) says which items each question needs. Tagging a question after it is written is error-prone. Synapse writes most of its own questions, so it can decide the items first.

## Decision (proposed)

- The selector picks a **set of items** (one, or several to target at once), and the question is **generated from that set**. Its tags are known by construction.
- An **embedding check** afterwards compares the question with the map ([ADR-0026](0026-embeddings-shortlist-then-llm-judge.md)). If it lands near items that weren't chosen, the LLM confirms whether it needs them too, and the tags are corrected.
- Questions from outside (past papers, practice sheets) are still tagged by shortlist and confirm ([ADR-0026](0026-embeddings-shortlist-then-llm-judge.md)).

## Alternatives considered

- **Generate freely, then tag:** simpler prompts, but tags are guesses.
- **Tags by construction with no check:** the model may write a question that quietly needs more than it was asked to test.

## Consequences

- Lets the selector target several weak items with one question, which fits marks per minute ([ADR-0003](0003-objective-exam-marks-per-minute.md)).
- A question built on several items makes it harder to tell which item caused a wrong answer.

## Sources

- Tatsuoka (1983), the Q-matrix. https://doi.org/10.1111/j.1745-3984.1983.tb00212.x
- Moore et al. (2024), LLM tagging of questions to knowledge components is imperfect. https://arxiv.org/abs/2405.20526
- Tags by construction: team judgement, no source.
