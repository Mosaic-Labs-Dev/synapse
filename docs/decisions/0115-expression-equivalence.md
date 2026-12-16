# ADR-0115: Require domain evidence before accepting equivalent expressions

- **Status:** Proposed (pending human review)
- **Date:** 2026-12-16
- **Deciders:** Pending
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** C79 proposed

## Context

[An expression check](https://github.com/Mosaic-Labs-Dev/vanilla/issues/105) can affect the [item mark](0039-per-item-marking.md). Agreement at sampled points can hide a missing domain point. An absolute tolerance can hide a sign error at a small scale.

## Proposal

Check the requested domain and the meaning of the criterion first. Use exact reasoning where supported and any numerical allowance given by the scheme. Leave unsupported comparisons inconclusive.
