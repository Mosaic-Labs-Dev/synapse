# ADR-0022: Item weight formula

- **Status:** Superseded by [ADR-0059](0059-topic-weights-bayesian-update.md)
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** [ADR-0059](0059-topic-weights-bayesian-update.md)
- **Parameters:** [A4](../parameters.md#a4), [C11](../parameters.md#c11), [C18](../parameters.md#c18)

## Context

[ADR-0021](0021-item-weight-sources-year-aware.md) sets which sources count and in what order. We need a way to combine them.

## Decision (proposed)

> **This formula is a guess with no evidence behind it.** Its shape (add the sources, multiply by recency, gate by syllabus) and every number inside it were chosen by the team without a source. Research into an evidence-based way to weight items is under way; expect this record to be superseded.

**weight = on current syllabus (0 or 1) × Σ over sources (marks × source weight × recency)**

- **Add the evidence:** each source contributes its marks times its source weight ([C18](../parameters.md#c18)), and the contributions add up.
- **Multiply the modifiers:** recency ([C11](../parameters.md#c11)) scales each contribution.
- **The syllabus is an on/off gate** ([A4](../parameters.md#a4)): a topic off the current syllabus gets zero.

## Alternatives considered

- **Multiply everything:** one missing source would zero an item.
- **Add everything, including the syllabus:** a dropped topic would keep weight from old papers.

## Consequences

- The shape of the formula, the source weights and the recency rate are all guesses for now.
- With no syllabus at all, the gate can't be applied, so recent past papers carry more of that job.

## Sources

- Team judgement, no source. **No evidence yet.**
