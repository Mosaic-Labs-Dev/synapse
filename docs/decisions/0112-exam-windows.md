# ADR-0112: Compare approximate dates without revealing the exam day

- **Status:** Proposed (pending human review)
- **Date:** 2026-12-16
- **Deciders:** Pending
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C44](../parameters.md#c44), proposed [C78](../parameters.md#c78)

## Context

[ADR-0046](0046-no-exam-date-long-term-retention.md) distinguishes a rough date from no date. To test either policy fairly, all plans must face the same assessment dates and study opportunities. The scheduler must not see the eventual date through a forecast.

## Proposal

Compare rolling horizons with known calendar bounds in an offline simulator. Keep the current objective and accept no new runtime default from this experiment.

## Calendar bounds under review

Use an exact confirmed date when available. Otherwise test an explicit inclusive period or the whole stated month and year. Condition on the remaining possible days. If the dates conflict, expire or lack a year, ask for clarification. Avoid silently rolling an expired date forward. With no date retain the [C44](../parameters.md#c44) 90-day reference and the existing alternatives. Keep [B7](../parameters.md#b7) unchanged.

The [calendar audit and paired simulation](../research/460-exam-windows.md) show how a scheduled date can fall on the boundary. Different hidden memory models favoured different horizons. The asymmetry of spacing costs cited in ADR-0046 concerns prescribed delays after a review. It cannot establish that extending a rolling planning horizon is safer. Treat equal weights in [C78](../parameters.md#c78) as a comparison, pending [human review](https://github.com/Mosaic-Labs-Dev/vanilla/issues/482). The evidence supplies no distribution of reporting error.

## Alternatives and consequences

Using a midpoint is simple but hides boundary risk. Learning weights may help if a learner later has enough paired approximate and confirmed dates. We have no validated adaptation rule. Leaving rough dates out postpones this choice but would limit [#114](https://github.com/Mosaic-Labs-Dev/vanilla/issues/114). Compare date handling before integrating a planner. An exact evaluation date must stay out of both scoring and time forecasts until it is supplied.

## Withdrawal

Retire C78 and this proposal and restore the C44 validation cell from 0afa790. Preserve the underlying evidence, existing date data and ADR-0046. [#482](https://github.com/Mosaic-Labs-Dev/vanilla/issues/482) lists the separate pilot files if withdrawing the study too.
