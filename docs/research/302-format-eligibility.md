# Which formats preserve the chosen skill?

[Research #302](https://github.com/Mosaic-Labs-Dev/vanilla/issues/302) · [Decision #303](https://github.com/Mosaic-Labs-Dev/vanilla/issues/303) · Proposed for human review

**Keep all ten formats and check each proposed pairing before scoring it.** Suppose the target is to recall a definition. Removing the definition from a card gives a recall task. Inventing a derivation so there are steps to fade introduces a new target. Conversely, a procedure may include a definition but reproducing that definition cannot establish execution. This is a counterexample to universal coverage under a fixed skill requirement, not a measured failure rate.

## What a pairing means

Compare the entire chosen set with the work the learner must perform, the materials actually available and the evidence the response can supply for each item. For teaching, include the follow-up check. Hold the target fixed when comparing formats. A learner's state can affect the value of practice without supplying a missing diagram or turning recognition into unaided production.

The [map schema](../../packages/core/src/map/types.ts) has no item type. Its optional quote, example question and page pointer can help identify the target, but a page pointer alone does not supply an image. The opposing rationale in [proposed ADR-0050](../decisions/0050-extraction-pipeline.md) is compatible with leaving extraction untyped. It does not establish that student state alone determines suitability.

The [short-answer generator](../../packages/core/src/questions/short-answer.ts) checks exact item IDs and uses the [question schema](../../packages/core/src/queue/types.ts) for rubric structure. These checks cannot establish that the prompt requires the intended work. [ADR-0027](../decisions/0027-generate-questions-from-chosen-items.md) anticipates a subsequent tag check and [ADR-0039](../decisions/0039-per-item-marking.md) requires a rubric part per tested item. Both constrain any proposed fallback.
