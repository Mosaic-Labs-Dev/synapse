# ADR-0044: Reserve past papers for timed practice; drill with isomorphs

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C30](../parameters.md#c30), [C31](../parameters.md#c31), [C32](../parameters.md#c32), [C33](../parameters.md#c33)

## Context

Past papers are the strongest source of item weights ([ADR-0021](0021-item-weight-sources-year-aware.md)) and a natural source of questions. A past paper sat under timed conditions is also the best exam practice a student has, and seeing its questions early spoils it.

## Decision (proposed)

**Reserve past-paper questions** that the student marks for timed conditions (see the toggle below). Use them for weighting and tagging, but don't ask them directly. Practise with **isomorphs** that keep the structure and skills in a new setting with new numbers. Aim for comparable difficulty.

**Isomorph check.** Each isomorph is checked against its original:
- **the same item tags**;
- **comparable demands** ([C32](../parameters.md#c32)). Check the steps, representations, help and response format against the full source. Withhold mismatches and unresolved cases. Give the variant its own [C4](../parameters.md#c4) estimate. Equal difficulty remains unverified ([review #415](https://github.com/Mosaic-Labs-Dev/vanilla/issues/415)).
- **no shared wording** ([C31](../parameters.md#c31)), so the original isn't spoiled.

**Timed papers feed the loop.** When a student sits a reserved paper, they upload their answers, or at least their marks per question. This is real exam format under real conditions, so it gives a **strong update** to the tagged items ([C33](../parameters.md#c33)). The scheduler can **plan when each paper is sat** ([ADR-0008](0008-architecture-map-loop-calendar.md)).

**Student control: a "save for timed conditions" toggle.** When the student uploads files at onboarding (or later), each past paper gets a toggle:
- **On:** the paper's **exact questions are never shown in practice**. Isomorphs of them are still used.
- **Off:** its questions can be used directly, for example for very old papers or ones the student has already done.

The toggle starts **on for the most recent few papers** ([C30](../parameters.md#c30)); this default is a guess.

## Alternatives considered

- **Use past-paper questions directly:** the most exam-like practice, but spoils the papers for timed attempts.
- **Don't use past papers for practice at all:** wastes the best guide to what the exam looks like.

## Consequences

- Isomorph generation and checking become part of question generation ([ADR-0027](0027-generate-questions-from-chosen-items.md)).
- A close copy can spoil the original. A misjudged difficulty can skew an [ability update](../research/401-isomorph-difficulty.md#what-the-timed-attempt-can-tell-us). A single later timed result cannot isolate difficulty drift from learning and changed conditions.
- Not storing past-paper questions for practice also sidesteps the open question of whether we may store them ([ADR-0028](0028-search-for-missing-past-papers.md)).

## Sources

- Simon & Hayes (1976). The understanding process: problem isomorphs. *Cognitive Psychology*, 8(2), 165–190. https://doi.org/10.1016/0010-0285(76)90022-0 (historical motivation, **unverified** here).
- [C32 research](../research/401-isomorph-difficulty.md) compares public physics questions and derives a conditional bound from the IRT model. The proposed check is team judgement, **unverified**.
- Morris, Bransford & Franks (1977), transfer-appropriate processing: practice under exam-like conditions matches the test. https://doi.org/10.1016/S0022-5371(77)80016-9
- Roediger & Karpicke (2006), retrieval practice. https://doi.org/10.1111/j.1467-9280.2006.01693.x
- The toggle and its default: team judgement, no source.
