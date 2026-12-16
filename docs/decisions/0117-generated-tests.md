# ADR-0117: Separate generated test evidence from awarded credit

- **Status:** proposed (pending human review)
- **Date:** 2026-12-16
- **Deciders:** Pending
- **Supersedes:** None
- **Superseded by:** None

## Context

[#442](https://github.com/Mosaic-Labs-Dev/vanilla/issues/442) asks how to assign marks from generated tests. Even when a reference solution passes, an incomplete set of checks can miss a mistake.

## Decision

Study reference validation and rubric-specific scoring separately. Withhold unsupported judgements. The transfer from developer fixtures to student work is **unverified**.
