# ADR-0112: Compare approximate dates without revealing the exam day

- **Status:** Proposed (pending human review)
- **Date:** 2026-12-16
- **Deciders:** Pending
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C44](../parameters.md#c44)

## Context

[ADR-0046](0046-no-exam-date-long-term-retention.md) distinguishes a rough date from no date. To test either policy fairly, all plans must face the same assessment dates and study opportunities. The scheduler must not see the eventual date through a forecast.

## Proposal

Compare rolling horizons with known calendar bounds in an offline simulator. Keep the current objective and accept no new runtime default from this experiment.
