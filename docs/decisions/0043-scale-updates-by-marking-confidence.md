# ADR-0043: Scale each update by how confident the marking is

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C29](../parameters.md#c29)

## Context

Per-item marking of free text ([ADR-0039](0039-per-item-marking.md)) is an LLM judgement and can be wrong, especially on rubric parts that need interpretation. Multiple-choice marking is certain.

## Decision (proposed)

Scale each item's update by **how confident the marking is** ([C29](../parameters.md#c29)). A certain mark (multiple choice) gives a full update; an uncertain free-text judgement gives a smaller one.

## Alternatives considered

- **Treat every mark as certain:** marking errors would move estimates as much as real evidence.

## Consequences

- We need a way to get a confidence for each mark (for example, the LLM states one, or several marking runs are compared).

## Sources

- Deng, H., Farber, C., Lee, J. & Tang, D. (2025). *Rubric-Conditioned LLM Grading: Alignment, Uncertainty, and Robustness.* arXiv:2601.08843v1, submitted 21 December 2025 and announced January 2026. https://arxiv.org/abs/2601.08843v1 (model agreement as a confidence signal)
