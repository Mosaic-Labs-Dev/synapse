# Can a selected option stand in for recall?

[Research #338](https://github.com/Mosaic-Labs-Dev/vanilla/issues/338) · [Decision #209](https://github.com/Mosaic-Labs-Dev/vanilla/issues/209) · [Proposed ADR-0077](../decisions/0077-fsrs-review-grades.md) · [B24](../parameters.md#b24)

**Keep B24 as a test baseline on existing memories.** In two experiments, people were more likely to produce the correct answer later if they first picked the right option. Neither result establishes that assigning Good or Again improves an individual's forecast over deferral. Deferring either choice alone is a precaution, still **unverified**. This confirms the [interpretation of #166](166-fsrs-grades.md#what-counts-as-an-observation) and leaves the [decision](https://github.com/Mosaic-Labs-Dev/vanilla/issues/209#issuecomment-7758234257) open. No change to B24 or ADR-0077 is needed.

- A **correct choice** can reflect unaided production, recognition when the answer appears among the options, elimination or guessing. For Good, require separate evidence such as an independently marked answer before the options or any help appeared.
- A **wrong choice** can reflect a failure to retrieve, a slip or a guess. Require independent evidence of failed retrieval for Again. An independently established failure before help counts once even if the final choice is right.
- **Keep the mark.** Resolve evidence per tested item ([ADR-0039](../decisions/0039-per-item-marking.md)). Do not assume that a wrong choice on a multipart question means every part failed. Deferral leaves the FSRS state and review clock untouched. Keep [ability evidence](../decisions/0071-ability-update-moment-matching.md) separate. Even certain marking ([C29](../parameters.md#c29)) cannot reveal how the learner chose.

## From a choice to a later answer

All sources checked 2026-12-16. Ratings concern the stated use. Direct evidence for assigning an automatic FSRS grade from the choice alone **in these sources** is absent.

**Butler, A. C., Karpicke, J. D. & Roediger, H. L. III (2007). [The effect of type and timing of feedback on learning from multiple-choice tests](https://doi.org/10.1037/1076-898X.13.4.273). Journal of Experimental Psychology: Applied, 13(4), 273–281.** Peer-reviewed article reporting two controlled experiments with 48 and 40 Washington University undergraduates respectively. Ages unreported. After 12 study-guide passages, participants answered 40 six-option questions. The delayed test required a typed word or phrase without options. Participants had to guess if necessary. These are the authors' pooled proportions for repeated questions in **Figure 2, p. 277**, grouped by the initial choice.

| Delay to typed test | Feedback after choice | Correct later given right | Correct later given wrong |
| --- | --- | ---: | ---: |
| One day | None | 70% | 11% |
| One day | Immediate | 78% | 52% |
| One day | After a ten-minute distractor task | 84% | 54% |
| One week | None | 65% | 7% |
| One week | Immediate | 73% | 39% |
| One week | Next day | 84% | 47% |

The gap within each row supports testing the choice as a predictor. Even a correct choice leaves room for later failure. A wrong choice can precede successful production, particularly with feedback. Feedback followed the first choice and could include further attempts. The study did not test help **before** the choice or measure whether participants could already produce the answer. Correctness itself was not randomly assigned. Easier items or stronger readers could account for some separation. The figure gives no per-cell denominators. The experiments share materials and differ in design. **Moderate** for a delayed association in this task, **weak** for generated exam tasks with existing memories. McDonnell Foundation and Institute of Education Sciences support. Other conflicts unverified.

**Karpicke, J. D. (2017). [Retrieval-based learning: A decade of progress](https://doi.org/10.1016/B978-0-12-809324-5.21055-9). Learning and Memory: A Comprehensive Reference, 2nd ed., vol. 2, 487–514, §§2.27.4.2–2.27.4.4.** This narrative review covers word-list experiments, college courses and seventh-grade science. Recognition supplies cues that production lacks. Competitive distractors can also elicit retrieval. Some studies favoured short-answer practice, others multiple choice. Some classrooms showed similar gains. Initial success, feedback and lure plausibility vary. A format-level practice benefit cannot validate the grade for one answer. **Moderate** for studying these differences. No pooled sample. External review status unverified. The author coauthored the study above and reviews his own work. NSF, Institute of Education Sciences and McDonnell Foundation support. Other conflicts unverified.

### Public data check

- **Reilly, W. B., Antony, J. W. & Ranganath, C. (2023 repository snapshot). [The limited reach of retrieval practice: Practice of science text material enhances retention of practiced material, but unpracticed material is unaffected](https://github.com/wbreilly/selective_retrieval_practice_science_texts/tree/53b47afd70c3551f3e49d0066c1f2a941f85bf2c), [Experiment 1 analysis](https://github.com/wbreilly/selective_retrieval_practice_science_texts/blob/53b47afd70c3551f3e49d0066c1f2a941f85bf2c/viruses_stats_imac2.nb.pdf).** Online science-text study. The multiple-choice model uses 2,040 observations from 170 participant IDs on 12 questions about viruses. The authors report better recall of practised ideas than in the control group. The corresponding comparisons by multiple-choice question type are inconclusive. The models include interactions, and the outcomes use different units. Both are final tests, so this comparison supplies no choice-to-later-recall estimate. **Weak** for transfer. Author analysis output, marked under review at that revision. Ages, conflicts and subsequent publication unverified.
- **ervanihank (2026 snapshot). [A meta-analysis of the impact of feedback timing on learning outcomes, extraction data](https://github.com/ervanihank/Meta_Analysis_Feedback_Timing/blob/76f9185cb7d011655d06ac3961dc273617a0d9c2/MA_Feedback_Data.csv).** Of 189 data rows, filtering `answer_type_in_training` equal to `MCQ` and `posttest_category` containing `recall` returned nine rows across four `unique_ID` values. All nine data-link fields were blank. The rows summarise conditions, with repeats per paper. For Butler 2007 the `type_posttest` field says MCQ despite the typed test on p. 275. **Weak**, useful for locating studies only. These rows cover tertiary text and STEM tasks. Ages, review status and conflicts unverified. This targeted search cannot rule out other paired data.

## What option count can tell us

Let R mean the learner could have produced the answer without seeing the options, C a correct choice, and W a wrong choice. For one valid response to a single-key question, write p = P(R), s = P(C given R), g = P(C given no R). For outcomes of positive probability, Bayes' rule gives

- P(R given C) = ps / [ps + (1 − p)g]
- P(R given W) = p(1 − s) / [p(1 − s) + (1 − p)(1 − g)].

Take [the example in #209](https://github.com/Mosaic-Labs-Dev/vanilla/issues/209#issuecomment-7758234257). If p = 0.9, recall always gives the right choice and everyone else guesses uniformly among four options, the posteriors are 36/37 and zero. The zero follows from assuming no slips. The first result assumes blind guessing whenever recall fails. [A1](../parameters.md#a1) supplies 1/k for such guesses only. Recognising the key or eliminating distractors can raise g. A misleading lure can lower it. For 0 < p < 1, when s > g a right choice raises p and a wrong one lowers it. If s = g, neither answer moves p, however many options there are.

For the special model s = 1 and g = 1/k with 0 < p < 1, reaching a hypothetical current-recall probability t after a correct answer requires k ≥ t(1 − p) / [p(1 − t)] for 0 < t < 1. There is no universal k as p approaches zero. Neither a prior nor a target is established here. Even knowing R would leave the effect of practice, feedback and delay on later recall unresolved.

## What the code can observe

At [d7bb5ef](https://github.com/Mosaic-Labs-Dev/vanilla/tree/d7bb5ef), the [question spec](../../packages/core/src/queue/types.ts) validates distinct options and an answer index ([A12](../parameters.md#a12)). The [marker contract](../../packages/core/src/marking/result.ts) records credit and marking confidence per item. [Migration 0002](../../packages/core/migrations/0002_sessions_attempts_marks.sql) has an answer-level guess flag. These fields cannot establish whether the learner retrieved an answer before the options appeared or received help for one part. [#244](https://github.com/Mosaic-Labs-Dev/vanilla/issues/244) tracks missing evidence.

In [the simulator](../../packages/sim/src/simulate.ts), `answer` multiplies an [IRT probability](../../packages/core/src/model/irt.ts) with a four-option guessing floor ([ADR-0072](../decisions/0072-selector-v1-working-choices.md)) by recall, prerequisites and focus. This product can fall below the floor. In an existing memory, both the hidden review and `learnFromAnswer` already pass Good for correct and Again for wrong. Testing that mapping against its own simulated labels would be circular.

## What deferral costs

**Measured coverage is unknown in every format.** No Vanilla learner records were used. The studies above and the stored fields cannot supply eligible review counts with item-level evidence. The [selector](../../packages/core/src/selector/score.ts) has five practice formats. The question spec distinguishes multiple choice from free text. A historical free-text row alone cannot identify which of the other four practice formats was used.

**Modelled coverage** uses the [synthetic cases from #345 at 67df8aa](https://github.com/Mosaic-Labs-Dev/vanilla/blob/67df8aa0212e99fb79f9688253d736c469533f5b/packages/sim/src/deferral.ts#L22-L55). Each case is a separate attempt on one directly tested item with an existing memory. Count each once, including deferrals. In each format, give Good for one unaided recall and Again for each of three demonstrated failures (unaided, despite help, before an assisted success). Defer one assisted success without an earlier verdict, two flagged guesses of opposite signs and one unknown verdict. In multiple choice, any clear verdict comes from independent evidence. Add one right and one wrong option alone, each valid, unassisted and unflagged, with no independent verdict.

The comparison changes only those last two decisions. The alternative adds Good for right and Again for wrong. Both policies here defer flagged guesses. The last column uses the alternative’s updates as denominator.

| Format | B24 updates / attempts | Alternative updates / attempts | Forgone / alternative updates |
| --- | ---: | ---: | ---: |
| Worded | 4/8 | 4/8 | 0/4 |
| **Multiple choice** | 4/10 | 6/10 | 2/6 |
| Card | 4/8 | 4/8 | 0/4 |
| Open-ended | 4/8 | 4/8 | 0/4 |
| Drawing | 4/8 | 4/8 | 0/4 |
| Total | 20/42 | 22/42 | 2/22 |

B24 gives up 20 percentage points of coverage in the multiple-choice example, one third of the other policy's updates. Counting only correct choices gives 5/10 with two Good grades. Counting only wrong choices also gives 5/10, with just one Good. If the failure despite help is deferred in both arms ([#331](https://github.com/Mosaic-Labs-Dev/vanilla/issues/331)), subtract one update per format from each arm. The gap in counts stays the same.

These are constructed frequencies. For any nonempty format with N eligible attempts and M qualifying option-only responses, the coverage gap is M/N. If B24 makes B updates, the share forgone is M/(B + M) when defined. An item reviewed only by such choices loses every update, leaving even its last review date stale. An item with independent verdicts on every review loses none through this rule.

**Self-rating alternative.** The [Anki Manual, Studying, answer buttons](https://github.com/ankitects/anki-manual/blob/deee69c857fd6d5f55c12939d0797ddb2a36aced/src/studying.md#L61-L77) (Anki contributors, 2025 revision) allows binary self-ratings. Official maintainer guidance is **strong** for button meanings, with no study sample or independent accuracy test. A research comparison could ask whether the learner recalled the answer before seeing the options. If r of the M cases yield usable ratings, coverage becomes (B + r)/N, here between 4/10 and 6/10. Responses might reflect hindsight. Measure nonresponse, extra time and later accuracy. A routine confidence prompt would conflict with [ADR-0014](../decisions/0014-confidence-signals.md).

## Reproduce the comparison

Run offline at the repository root with Node 24 and workspace dependencies installed. Use the [#166 example](166-fsrs-grades.md#why-the-distinction-matters) clock, [B6](../parameters.md#b6) defaults and the selector's retention argument for due dates. Each branch starts from the same prior. Counts print in order of B24, adding right only, adding wrong only and adding both.

```sh
node --import tsx --input-type=module <<'JS'
import assert from "node:assert/strict";
import { DEFAULT_OPTIONS, Fsrs, loadTunables, PRACTICE_FORMATS } from "./packages/core/src/index.ts";
const fsrs = Fsrs.fromTunables(await loadTunables());
const retention = DEFAULT_OPTIONS.plannedRetention;
const prior = fsrs.review(undefined, "good", new Date("2026-01-01T09:00Z"), retention);
const attempt = new Date("2026-01-04T09:00Z");
const probe = new Date("2026-01-11T09:00Z");
const states = { defer: prior };
for (const grade of ["good", "again"]) {
  states[grade] = fsrs.review(prior, grade, attempt, retention);
}
for (const [grade, state] of Object.entries(states)) {
  console.log(grade, state.stability, fsrs.recallAt(state, probe));
}
const common = {
  unaidedRecall: "good", unaidedFailure: "again", failureDespiteHelp: "again",
  failureBeforeHelp: "again", assistedOnly: "defer", rightGuess: "defer",
  wrongGuess: "defer", unknown: "defer"
};
const arms = [{}, { right: "good" }, { wrong: "again" }, { right: "good", wrong: "again" }];
const totals = arms.map(() => 0);
for (const format of PRACTICE_FORMATS) {
  const events = Object.keys(common);
  if (format === "multiple-choice") events.push("right", "wrong");
  assert.equal(events.length, format === "multiple-choice" ? 10 : 8);
  const counts = arms.map((arm, i) => {
    const grades = events.map(e => common[e] ?? arm[e] ?? "defer");
    const n = grades.filter(g => states[g].lastReview === attempt.toISOString()).length;
    totals[i] += n;
    return n;
  });
  console.log(format, events.length, counts);
  assert.deepEqual(counts, format === "multiple-choice" ? [4, 5, 5, 6] : [4, 4, 4, 4]);
}
assert.deepEqual(totals, [20, 21, 21, 22]);
JS
```

Seven days after the attempt, the [core](../../packages/core/src/model/fsrs.ts) predicts recall of 0.774 for deferral, 0.940 for Good and 0.684 for Again. Stability in days is 2.3065, 13.827 and 0.637 respectively. A false Good could postpone needed practice. A false Again could bring it forward unnecessarily. Deferral can miss genuine improvement or forgetting. For a fixed true recall probability q, expected squared error of forecast f is q(1 − q) + (f − q)². Either policy can be closer. Figure 2 measures typed correctness after different histories and cannot supply q for this memory.

## How to decide

In [replay](https://github.com/Mosaic-Labs-Dev/vanilla/issues/169), keep the same learner's history, ability updates, [memory onset](../parameters.md#c43) and B6 weights fixed across arms. Record format, k, chosen option, any verdict before seeing options, help, feedback timing, guess evidence and missing observations. Keep unknown help separate from no help. Missing timing alone does not invalidate a clear verdict under ADR-0077. Leave [B4](../parameters.md#b4) unset. Fit any candidate only on earlier sessions for that learner ([ADR-0006](../decisions/0006-per-student-data-only.md)).

Predict the next directly assessed unaided response on the same item before observing it. Combine ability and memory as in [ADR-0051](../decisions/0051-score-by-change-in-exam-day-marks.md). Compare calibration and paired squared error on identical future probes, including those after deferrals. Report repeated stems and new questions separately. Break down results by delay, k, help, feedback and initial correctness. Report uncertainty, missing probes and update coverage over **all** eligible attempts. Compare exam-format marks and study time separately, especially if the exam itself rewards selection. Replay cannot reveal what another schedule would have taught. Test that under [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md) before changing selection. Keep [#167](https://github.com/Mosaic-Labs-Dev/vanilla/issues/167) gated on the decision and evidence collection.
