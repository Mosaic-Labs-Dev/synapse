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

Merge items only when the judge says “same”. Log every merge and allow it to be undone. This protects the attribution of past answers while the costs of both errors remain unmeasured. Keep a record that can restore the separated item. Do not assume that propagation repairs a split.

For a new lecture joining stored items, require a positive same judgement even when labels match exactly. Keep the stored key. Leave doubtful cases separate. Preserve the decision, both keys and the original item. Verify restoration of affected links and attribution of past answers before enabling appends. This proposal neither implements appends nor changes initial extraction.

## Evidence and alternatives

The [source and code audit](../research/474-merge-evidence.md) distinguishes a missing error budget from a measured excess of false matches. Similarity supplies candidates. The reviewed evidence supports reversibility as an audit criterion. It does not establish that similarity alone causes excessive merging. The cost ranking in [ADR-0018](0018-merge-cautiously.md) remains team judgement, unverified. A missed duplicate may also waste time and split a history. [ADR-0019](0019-similar-to-edges.md) supplies no dedicated similarity link.

Reusing the [initial exact-label pass](0050-extraction-pipeline.md#L79) avoids calls but can conflate different testable skills. A judge may also err. Measure both paths under [#473](https://github.com/Mosaic-Labs-Dev/vanilla/issues/473). [#477](https://github.com/Mosaic-Labs-Dev/vanilla/issues/477) concerns which verdicts to record. Keep the [initial write boundary](0088-initial-sqlite-map.md) until the append design is reviewed.

## Withdrawal

[Review #484](https://github.com/Mosaic-Labs-Dev/vanilla/issues/484) covers this choice. Withhold or retire this proposal and restore the C20 row and decision index entry from 0afa790. Retain ADR-0018 and the audit. No runtime change or reversal of stored data.
