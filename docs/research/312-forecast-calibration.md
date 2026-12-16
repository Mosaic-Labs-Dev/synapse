# Checking exam-day forecasts, and when to re-fit FSRS weights per student

[#312](https://github.com/Mosaic-Labs-Dev/vanilla/issues/312) asks for three things. The first is the forecast log that [ADR-0051](../decisions/0051-score-by-change-in-exam-day-marks.md) calls for ("Log predicted against actual recall"). The second is a rule for when to re-fit the FSRS weights ([B6](../parameters.md#b6), "threshold TBD") on one student's own history. The third is a measurable test for [#81](https://github.com/Mosaic-Labs-Dev/vanilla/issues/81)'s "estimated per item and topic".

**Recommendation, proposed pending human review.**

1. Log every forecast the selector acts on, next to the outcome of the student's later unaided answer on that item (schema below).
2. Judge forecasts with **log loss** and a **binned calibration error**, the metrics used by the open spaced-repetition benchmark, plus a comparison with a constant forecast. These need no threshold to be meaningful.
3. Re-fit B6 using the FSRS optimiser's own data rules. Below 8 graded reviews, keep the defaults. From 8 to 63, fit only the initial stabilities. From 64, fit all weights. Re-fit when the count of graded reviews doubles, and **keep the new weights only if they forecast the student's newest reviews better than the current weights**. The thresholds come from flashcard software. Whether they suit exam questions is **unverified**.
4. Make #81 testable as: on each student's own log, the model's forecasts have lower log loss than the student's own running accuracy used as a constant forecast. In the simulator, where the truth is known, the calibration error is reported for each scenario.

## The forecast log

ADR-0051 scores a candidate by the change in expected exam-day marks, using the chance of answering correctly now (IRT ability with guessing) and FSRS recall on the exam date. Neither is checked against outcomes today, and the store keeps no predictions (migrations 0001 to 0007 record attempts and marks, not forecasts).

One row per item each time the selector shows a question that tests it:

| Field | Meaning |
|---|---|
| `learner_id`, `item_id`, `question_id`, `created_at` (UTC) | Usual store fields ([ADR-0069](../decisions/0069-sqlite-store-portable-to-postgres.md)) |
| `p_correct_now` | The model's chance that the student gets this item right on this question, as used by the selector |
| `p_recall_now` | FSRS retrievability for the item at this moment (null if no memory has started, [#205](https://github.com/Mosaic-Labs-Dev/vanilla/issues/205)) |
| `p_recall_exam`, `exam_at` | FSRS retrievability projected to the exam date, if one is set |
| `model_version` | Tunables and FSRS weights in use, so a re-fit can be compared with what came before |
| `outcome` | Filled in later from the mark: correct, wrong or deferred, by the grading rules in [166-fsrs-grades.md](166-fsrs-grades.md) |

Only **unaided** outcomes count. A hinted, guessed or disputed answer is deferred and left out of every metric, as in the FSRS grade rules. `p_correct_now` is scored against this question's outcome. `p_recall_now` is scored against the same outcome only for items with a memory. `p_recall_exam` can only be scored if the item is tested unaided on or near the exam date, so it will be checked rarely. The log is per student and stays on the student's machine ([ADR-0006](../decisions/0006-per-student-data-only.md)).

## Metrics and how much data they need

| Metric | What it measures | Source |
|---|---|---|
| Log loss (mean negative log-likelihood) | Overall forecast quality. A proper scoring rule, so honest probabilities score best | Gneiting & Raftery (2007), *Strictly proper scoring rules, prediction, and estimation*, JASA, [doi:10.1198/016214506000001437](https://doi.org/10.1198/016214506000001437) |
| Brier score | The same, on a squared scale that is easier to read | Brier (1950), Monthly Weather Review, [doi:10.1175/1520-0493(1950)078<0001:VOFEIT>2.0.CO;2](<https://doi.org/10.1175/1520-0493(1950)078%3C0001:VOFEIT%3E2.0.CO;2>) |
| RMSE (bins) | Calibration: within each bin of forecasts, the gap between the average forecast and the actual share correct | Open spaced-repetition [benchmark](https://expertium.github.io/Benchmark.html), which uses it with log loss and AUC on about 350 million reviews from about 10,000 collections |
| Gain over a constant forecast | Log loss of the model minus log loss of the student's own running accuracy. Below zero means the model adds something | Follows from log loss. It needs no chosen threshold |

How much data is enough is not settled. Binned calibration needs several outcomes per bin, and one student produces few. The bin count and the minimum number of logged outcomes before reporting it are **TBD**. Report log loss and the gain over a constant forecast from the first outcomes, with an interval, and binned calibration only once there are enough.

## Re-fitting B6 on one student

| Evidence | What it says |
|---|---|
| fsrs-rs optimiser, [`src/training.rs` at dfb357e](https://github.com/open-spaced-repetition/fsrs-rs/blob/dfb357e561f092bd8223a79a005759626ebc00e8/src/training.rs#L576-L600) | With fewer than 8 review items it returns the default (or current) weights. From 8 up to `MIN_ITEMS_TO_TRAIN` = 64 it fits only the first four weights (initial stability by first rating) and keeps the rest at their defaults. Full training starts at 64 |
| Anki FSRS FAQ, [Q4 and Q6](https://docs.ankiweb.net/faqs/frequently-asked-questions-about-fsrs.html) | Since Anki 24.06.3 the optimiser runs with any number of reviews. It suggests re-optimising each time the review count doubles (100, 200, 400 …) |
| Open spaced-repetition [benchmark](https://expertium.github.io/Benchmark.html) | Optimised FSRS-6 had lower log loss than FSRS-6 with defaults in 84.3% of collections. Defaults win more often when there are few reviews. Evaluation uses a time-series split: fit on older reviews, test on the next block |

**Recommended method.** Count graded reviews (`good` or `again` under [B24](../parameters.md#b24), with deferred ones left out). Apply the fsrs-rs rules at 8 and 64. Re-fit when the count doubles. Before using new weights, fit on all but the student's newest block of reviews and compare log loss on that block with the current weights. Keep whichever is lower, and record both in `model_version`. This takes the benchmark's time-series check down to one student. It also handles the case where defaults beat a fit on little data, without picking a threshold of our own. Fitted weights must stay inside py-fsrs's bounds (already enforced in `packages/core/src/model/fsrs.ts`). No pooling: the fit starts from the published defaults, not from other students.

**Unverified.** The 8 and 64 thresholds and the doubling rule were set for flashcard reviews with self-ratings. Our reviews are rubric items graded `good` or `again` by a marker. Whether those thresholds give a stable fit, and whether FSRS transfers at all to multi-step questions (the risk ADR-0051 already names), is what the log above will show. Core has no optimiser. A port of the fsrs-rs training loop, or a smaller fit, is build work for [#167](https://github.com/Mosaic-Labs-Dev/vanilla/issues/167) and its follow-ups, and needs its own issue.

## A measurable form for #81

For "ability, uncertainty and forgetting are estimated per item and topic", the issue could add:

- **On real data:** for each student, the forecast log exists. Log loss and the gain over a constant forecast are reported for `p_correct_now`, and for `p_recall_now` where memories exist. The gain is below zero once enough outcomes are logged (how many is **TBD**, see above).
- **In the simulator** ([ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md)): simulated students have known true ability and forgetting. Each scenario reports log loss and RMSE (bins) of the model's forecasts against simulated outcomes. This checks the estimation code, not the transfer of FSRS to real students.

This is a suggestion for the epic's owner. This note does not edit #81.

## Changes this suggests

- **B6:** replace "threshold TBD" with a pointer to the method above, marked proposed and unverified. No weight values change.
- **New store table** for the forecast log, in a new migration, when #167 or the selector work builds it. Not in this PR.
- **No new parameter rows yet.** The bin count, the minimum logged outcomes and the newest-block size for the re-fit check each need a row when they are built. Until there is evidence, each is **TBD** with this note as the source.

## What would settle it

- Build the log and run it in the simulator, then on real use.
- Port or reuse an FSRS optimiser, and measure on logged data how often a per-student fit beats the defaults on the newest block at 8, 64 and more graded reviews.
