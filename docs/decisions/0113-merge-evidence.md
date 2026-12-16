# ADR-0113: Keep identity decisions separate from error costs

- **Status:** Proposed (pending human review)
- **Date:** 2026-12-16
- **Deciders:** Pending
- **Supersedes if accepted:** [ADR-0018](0018-merge-cautiously.md)
- **Superseded by:** None
- **Parameters:** [C20](../parameters.md#c20)

## Context

[Incremental updates](https://github.com/Mosaic-Labs-Dev/vanilla/issues/140) must preserve which skill an existing answer belongs to. A related skill may still require its own question. The [source review](https://github.com/Mosaic-Labs-Dev/vanilla/issues/474) asks whether a missed duplicate is usually cheaper than a wrong merge.

## Proposal

Keep the cautious rule as a judgement about protecting history, pending evidence on both error costs. Keep a record that can restore the separated item. Do not assume that propagation repairs a split.
