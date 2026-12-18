# How many items to send the merge judge at once

[Research #476](https://github.com/Mosaic-Labs-Dev/vanilla/issues/476) · [Epic #4](https://github.com/Mosaic-Labs-Dev/vanilla/issues/4) · [C88](../parameters.md#c88) · [ADR-0050](../decisions/0050-extraction-pipeline.md) · [`merge.ts`](../../packages/core/src/extraction/merge.ts)

**Keep 20 new items per request for now, read from `tunables.yaml` as C88,
and measure before relying on it.** The value had no row and no source. No
study tests our task, so 20 stays team judgement, **unverified**. Published
batching studies on other tasks point the same way: larger batches can lower
accuracy, by an amount that depends on the model and the task. A smaller
batch costs more requests, not more tokens per item, so the measurement
below is cheap compared with a wrong merge.

## What the batch is

Merging runs lecture by lecture. Each new item whose label or embedding is
close to an earlier item goes to the LLM judge with its candidates. The
judge returns, for each new item, the candidate it is the same as or null.
C88 sets how many new items share one request. Each item brings up to
[C8](../parameters.md#c8) embedding neighbours plus any label matches
([C48](../parameters.md#c48)), so a batch of 20 can hold well over 20 pairs.

## Evidence from batching studies

| Study | Task and model | What happened as batches grew |
| --- | --- | --- |
| [Cheng, Kasai and Yu 2023](https://aclanthology.org/2023.emnlp-industry.74) ([arXiv](https://arxiv.org/abs/2301.08721)) | 10 QA, arithmetic and NLI datasets; Codex, batches of 2 to 6 | "Performance typically decreases as b increases", with a clear drop at 6 on four of five datasets in one table. Not monotonic: some tasks peak at 3. Long inputs suffered most (WikiTQ: 60.3 singly, 38.0 at 6). |
| [Lin et al. 2024, BatchPrompt](https://arxiv.org/abs/2309.00384) (ICLR 2024) | BoolQ, QQP, RTE; GPT-3.5 and GPT-4, batches of 16 to 160 | An item's answer changes with its position in the batch. BoolQ, one round: GPT-4 90.6% singly, 89.1% at 16, 87.8% at 32, 72.8% at 64; GPT-3.5 86.8% singly, 77.5% at 16, 70.0% at 32. Repeated votes with shuffled order recovered most of the loss. |

What carries over: both studies batch independent judgements in one prompt,
as the merge judge does, and both find losses that grow with batch size and
vary by model. What does not: neither tests duplicate detection between
course items, neither uses current models, and each item in our batch
carries several candidates, so prompts are longer than the batch size
suggests. Neither study supports 20 or any other number for this task.

## Measurement

No API key is available to this change, so the measurement is not run here.
On one course with a known key and model:

1. Run merging once and keep every new item with its candidates (the judge's
   input), so every run judges the same pairs.
2. Judge them at batch sizes 1, 5 and 20, twice each, shuffling the order
   within each run. Repeating each size shows how much decisions change
   between runs at the same size, so that noise is not read as a batch
   effect.
3. Report, for each size, the share of items whose decision differs from the
   batch-size-1 runs, beyond the run-to-run share at size 1, and the
   requests and tokens used.
4. If a hand-checked sample from [#473](https://github.com/Mosaic-Labs-Dev/vanilla/issues/473)
   exists, also report wrong and missed merges against it per size.

Record the model and course with the result. Change C88 in a PR that links
it.

## What changed

`JUDGE_BATCH = 20` in `merge.ts` became C88 in `tunables.yaml` with the same
value, so the measurement can vary it without a code change. Behaviour is
unchanged.
