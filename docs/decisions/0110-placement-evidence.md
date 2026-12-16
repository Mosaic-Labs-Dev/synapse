# ADR-0110: Evaluate placement against immediate study

- **Status:** Proposed (pending human review)
- **Date:** 2026-12-16
- **Deciders:** Pending
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C6](../parameters.md#c6), [C16](../parameters.md#c16)

## Context

[ADR-0012](0012-placement-diagnostic.md) starts with uncertain, connected items. A tighter estimate after asking more questions can come at the expense of study. [#307](https://github.com/Mosaic-Labs-Dev/vanilla/issues/307) asks whether targeting and stopping improve the result for the same time budget.

## Proposal

Compare each candidate with immediate study. Measure direct forecasts on common probes and count time spent on the diagnostic against the same exam. Keep continuous estimates available as a comparator for any classification rule.
