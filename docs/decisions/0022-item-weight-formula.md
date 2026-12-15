# ADR-0022: Item weight formula

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [A4](../parameters.md#a4), [C11](../parameters.md#c11), [C18](../parameters.md#c18)

## Context

[ADR-0021](0021-item-weight-sources-year-aware.md) sets which sources count and in what order. We need a way to combine them.

## Decision (proposed)

**weight = on current syllabus (0 or 1) × Σ over sources (marks × source weight × recency)**

- **Add the evidence:** each source contributes its marks times its source weight ([C18](../parameters.md#c18)), and the contributions add up.
- **Multiply the modifiers:** recency ([C11](../parameters.md#c11)) scales each contribution.
- **The syllabus is an on/off gate** ([A4](../parameters.md#a4)): a topic off the current syllabus gets zero.

## Alternatives considered

- **Multiply everything:** one missing source would zero an item.
- **Add everything, including the syllabus:** a dropped topic would keep weight from old papers.

## Consequences

- Source weights and the recency rate are guesses for now.
- With no syllabus at all, the gate can't be applied, so recent past papers carry more of that job.

## Sources

- Team judgement, no source.
