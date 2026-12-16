# What does partial credit predict about later recall?

[Research #339](https://github.com/Mosaic-Labs-Dev/vanilla/issues/339) · [Decision #209](https://github.com/Mosaic-Labs-Dev/vanilla/issues/209) · [B24](../parameters.md#b24) · [Proposed ADR-0077](../decisions/0077-fsrs-review-grades.md)

**Keep the mark and defer an unresolved memory grade as the test baseline.**
A learner can retrieve a method and lose marks in the arithmetic. Another
can miss the method and still earn marks for a correct intermediate step.
The same score could follow either event. Where independent evidence resolves
retrieval, test Good for unaided recall or Again for clear failure, once.

This recommendation limits what the system infers. It has **weak** evidence
for prediction. In simulation, deferring can miss a real change in memory.
In public practice sequences, keeping the partial score improved prediction
of the next score on average. Those sequences cannot tell us how often a
student later recalls the answer without help.

## Five forecasts for one ambiguous review

Start from an existing memory. Consider a valid [item mark](../decisions/0039-per-item-marking.md)
with earned share s strictly between zero and one, no help or guess and no
separate retrieval verdict. Keep ability fixed to isolate forgetting
([ADR-0051](../decisions/0051-score-by-change-in-exam-day-marks.md)).
G, A and H are the [B6](../parameters.md#b6) probabilities at the **same
future probe** after Good, Again and Hard. Each starts from the same prior.

| Treatment | Prediction | Assumption under test |
| --- | --- | --- |
| Pass criterion | G for pass, A for fail, D if absent | A stated item rule can stand in for recall. For example, a rubric might require the correct method or might require a correct result too. Supply the rule's verdict. Never import a course cutoff. |
| Fractional | F = sG + (1 − s)A | The share is the weight on the successful retrieval branch. This borrows neither a continuous FSRS grade nor the [C69](../parameters.md#c69) likelihood for ability. |
| Down-weight | D + w(F − D), for every 0 < w < 1 | Ambiguous evidence moves the forecast partway from deferral to the fractional prediction. Neither [ADR-0014](../decisions/0014-confidence-signals.md) on rapid guesses nor [C29](../parameters.md#c29) on marker confidence supplies w. |
| Defer | D from the original state | Keep stability, difficulty and last review unchanged. The memory still ages. |
| Partial as Hard | H | Every partial follows a success branch, even when the missed step was essential. |

F and its discounted version mix probabilities after projecting intact
states. Neither overwrites a timestamp or produces a single state for the
next review. Randomly selecting a branch would give a different loss.
These are **one-step comparisons only**. No new rating or discount is proposed.
For this isolated review, deferral and an absent criterion withhold the
update. Hard and a known criterion each update once. F assigns all weight
to updated branches. Its discount leaves weight 1 − w on the unchanged state.

## Paired simulation

Reproduce offline from the root with Node 24 and installed workspace dependencies.

```sh
node --conditions=development --import tsx packages/sim/src/partial-recall-report.ts
node_modules/.bin/vitest run packages/sim/test/partial-recall.test.ts
```

The [experiment](../../packages/sim/src/partial-recall.ts) resets the
[#166 example](166-fsrs-grades.md#why-the-distinction-matters) for each case.
Start with Good on 1 January 2026 at 09:00 UTC. Review three days later.
Use the [selector's planned retention](../decisions/0072-selector-v1-working-choices.md)
only for due dates. No further reviews precede the probe.

- Vary s over the [working mark](../../packages/core/test/marking-result.test.ts)
  ¾, its complement ¼ and the midpoint ½. Vary the probe lag over
  [FSRS test](../../packages/core/test/fsrs.test.ts) intervals and #166's week.
  These are examples, never cutoffs.
- Use the four distinct [simulator memories](../../packages/sim/src/students.ts)
  under [C41](../parameters.md#c41). FSRS runs at normal, double and half
  speed. The power-law model adds a trace for any review regardless of grade.
  Cross each with a hidden Again, no effective review, Hard or Good. These
  are stress cases. The simulator supplies no frequency for each given s.
- Each of the 192 cases has **one shared probability q** of unaided recall
  from that hidden memory, even when the forecast defers. Model an ideal
  probe that reads recall directly. This bypasses question difficulty,
  prerequisites, guessing and focus. The [ordinary simulator](../../packages/sim/src/simulate.ts)
  instead generates binary correctness and updates existing memories with
  Good or Again. It does not generate partial marks.

### Forecasts

The [report](../../packages/sim/src/partial-recall-report.ts) emits one JSON
line per case. Read `p` for forecasts and `loss` for their errors. Only F and
its discount depend on s. An absent criterion always gives D.

| Days after partial | Pass | Fail | D | Hard | F at ¼ | F at ½ | F at ¾ |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.01 | 0.9999 | 0.9976 | 0.8807 | 0.9998 | 0.9982 | 0.9988 | 0.9993 |
| 1 | 0.9895 | 0.8661 | 0.8580 | 0.9846 | 0.8970 | 0.9278 | 0.9587 |
| 7 | 0.9397 | 0.6837 | 0.7744 | 0.9179 | 0.7477 | 0.8117 | 0.8757 |
| 30 | 0.8388 | 0.5520 | 0.6585 | 0.8019 | 0.6237 | 0.6954 | 0.7671 |

After a day even Again predicts more recall than deferring, because the
review resets the clock. After a week the shorter stability dominates.
At that delay a quarter mark pulls F below D and a half mark pulls it above.

### Which prediction is closer?

For binary recall the expected Brier loss is
`q(1−p)² + (1−q)p² = q(1−q) + (p−q)²`.
Compare the excess `(p−q)²` within each row. Lower is better. For down-weighting
add `linear × w + quadratic × w²` to the D column, where
`linear = 2(D−q)(F−D)` and `quadratic = (F−D)²`.
This covers the whole interval without fitting to future outcomes.

Selected seven-day cases at half credit follow. The quadratic term is
0.00139 throughout this table. Values are rounded after evaluation.

| Hidden memory and review | q | Pass | Fail | F | D | Hard | Linear |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Matched, Again | 0.68368 | 0.06557 | 0.00000 | 0.01639 | 0.00822 | 0.05485 | 0.00677 |
| Matched, none | 0.77437 | 0.02735 | 0.00822 | 0.00139 | 0.00000 | 0.02060 | 0.00000 |
| Matched, Hard | 0.91788 | 0.00048 | 0.05485 | 0.01127 | 0.02060 | 0.00000 | −0.01072 |
| Matched, Good | 0.93975 | 0.00000 | 0.06557 | 0.01639 | 0.02735 | 0.00048 | −0.01235 |
| Fast, Good | 0.92228 | 0.00031 | 0.05693 | 0.01222 | 0.02188 | 0.00002 | −0.01105 |
| Slow, Again | 0.74068 | 0.03963 | 0.00325 | 0.00505 | 0.00114 | 0.03140 | 0.00252 |
| Slow, none | 0.83886 | 0.01018 | 0.02408 | 0.00074 | 0.00416 | 0.00624 | −0.00482 |
| Power law, any review | 0.91240 | 0.00075 | 0.05231 | 0.01014 | 0.01905 | 0.00003 | −0.01031 |
| Power law, none | 0.61611 | 0.10474 | 0.00457 | 0.03826 | 0.02505 | 0.09107 | 0.01182 |

In the matched model the same branch gives zero excess by construction.
In the slow model deferral beats Again after a lapse, but F beats deferral after
no effective review. Hard comes close for any power-law review because this
model gives a failure the same trace as a success. These reversals show how
a grading rule can compensate for an incorrect forgetting curve.

Discounting can also beat both endpoints. For the slow model after Again,
at half credit and **one day**, D = 0.8580, q = 0.9089 and F = 0.9278.
Solving for a forecast equal to q gives w = (q − D)/(F − D) ≈ 0.729
from unrounded numbers. This uses the hidden answer and cannot set a weight.
Counting wins across these cases would assign arbitrary frequencies to
review effects and delays.
The [tests](../../packages/sim/test/partial-recall.test.ts) check the pairing,
clock, mixture and loss calculation. **Strong** for these deterministic
calculations, **weak** for real learners. No selector picks or exam gains
were measured.

## Public data and contrary evidence

Sources checked 2026-12-16. None of the inspected files pairs partial item
marks with a timed, independently verified unaided recall outcome.

### Does a partial score help predict the next score?

**Liu, F., Bu, C., Zhang, H., Wu, L., Yu, K. & Hu, X. (2024).
[FDKT: Towards an Interpretable Deep Knowledge Tracing via Fuzzy Reasoning](https://doi.org/10.1145/3656167).
ACM Transactions on Information Systems 42(5).** Peer-reviewed journal.
The [author's publication list](https://github.com/kuiy/kuiy.github.io/blob/a1e83a9e39cdccc151a3a7dc0ae40cefaeb5c10e/index.html#L387)
dates acceptance to 2024. The code repository's citation block says 2023.
Access to the [authors' summary](https://github.com/DMiC-Lab-HFUT/FDKT/blob/37d03774371c4abc866e2bacc4f86e2d70f2e7a7/README.md),
[code](https://github.com/DMiC-Lab-HFUT/FDKT/blob/37d03774371c4abc866e2bacc4f86e2d70f2e7a7/model/fdkt.py#L235-L246)
and [test file](https://github.com/DMiC-Lab-HFUT/FDKT/blob/37d03774371c4abc866e2bacc4f86e2d70f2e7a7/testing.txt).
Full article unavailable. The authors represent continuous scores with fuzzy
sets and report improved performance across four datasets. Sample sizes for
the paper, the contribution of the partial scores alone and conflicts
remain **unverified**.

**Independent check on the file, without training FDKT.** Its [format](https://github.com/DMiC-Lab-HFUT/FDKT/blob/37d03774371c4abc866e2bacc4f86e2d70f2e7a7/README.md#L68-L80)
gives 256 sequences with 267,150 scores. Within each sequence and concept,
use every partial with both an earlier score and a following score, in file
order. This leaves 191,069 paired predictions. Reset each comparison to
the same mean of all earlier scores for that concept. Predict the next
observed score. Average squared error within sequence, then equally across
sequences. No history crosses a sequence boundary.

| Use of current partial only | Mean squared error | Sequences beating omission |
| --- | ---: | ---: |
| Omit it or leave an absent pass rule unresolved | 0.050718 | — |
| Add its earned share as one observation | 0.047250 | 254 of 256 |
| Add a success (one full score) | 0.047019 | 239 of 256 |

For a forecast moved weight w from omission toward the share update,
mean squared error is approximately
`0.05071836 − 0.00490068w + 0.00143207w²`. It falls throughout [0, 1].
Counting a success even beats using the share in 164 sequences. This
challenges automatic deferral and motivates testing a success branch.
The proxy gives full credit to a success. FSRS Hard also has its own
stability penalty. **Weak for transfer.** A repeated concept may be a
different exercise. The file lacks timestamps, explicit pass criteria,
help, retrieval verdicts and probe format. Subject, age, score construction
and sequence provenance are unverified. Practice order, difficulty and
overlapping histories could explain differences. These are descriptive
results, with no claim of independent trials.

To reproduce, save the linked file as `testing.txt` outside the checkout
and run with Python 3.10 or later in that directory.

```python
from collections import defaultdict
from statistics import fmean

lines = open("testing.txt").read().splitlines()
groups = []
for n, ids, scores in zip(*[iter(lines)] * 3, strict=True):
    sequence = defaultdict(list)
    for k, x in zip(ids.split(), scores.split(), strict=True):
        assert 0 <= float(x) <= 1
        sequence[k].append(float(x))
    assert sum(map(len, sequence.values())) == int(n)
    rows = []
    for xs in sequence.values():
        total = 0
        for i, (s, y) in enumerate(zip(xs, xs[1:])):
            if i and 0 < s < 1:
                d = total / i
                f = (total + s) / (i + 1)
                h = (total + 1) / (i + 1)
                rows.append(((d-y)**2, (f-y)**2, (h-y)**2,
                             2*(d-y)*(f-d), (f-d)**2))
            total += s
    if rows:
        groups.append(list(map(fmean, zip(*rows))) + [len(rows)])
print(len(lines)//3, sum(map(int, lines[::3])), len(groups), sum(g[-1] for g in groups))
print(*list(map(fmean, zip(*groups)))[:-1])
print(*(sum(g[j] < g[0] for g in groups) for j in (1, 2)))
print(sum(g[2] < g[1] for g in groups))
```

### What else is measured?

- **Nam, S., Frishkoff, G. A. & Collins-Thompson, K. (2017).
  [Predicting Short- and Long-Term Vocabulary Learning via Semantic Features of Partial Word Knowledge](https://github.com/hgse-s435/week4-data-cleaning-jzahir/blob/6502381fac7dcd195d469eba31710816a364a92d/Papers/paper9.txt).
  Educational Data Mining, [paper 65](https://github.com/bibtex/bibtex.github.io/blob/64cce3f5363f3098bf455658b50f28265893e75e/EDM-2017-NamFC.html#L42-L48).**
  Conference paper read as a text extraction. Original typesetting and review
  process unverified. In a classroom study of 280 US pupils in grades 6–8,
  learners typed synonyms in context. The analysis retained 818 complete
  sequences under selected conditions, then 449 with immediate success for
  the week-delay analysis. In repeated tenfold cross-validation of mixed
  logistic models, Table 3 gives AUC 0.68 for the selected word2vec distance
  and response-change model, 0.67 for timing and 0.65 for the baseline.
  Section 4.1.2 qualifies the advantage over baseline on AUC. **Weak**
  support for retaining detail beyond time. The test involved selecting
  synonyms from five choices. Multiple practice responses and conditioning
  on success limit transfer. US Institute of Education Sciences funding.
  Other conflicts unverified.
- **Settles, B. & Meeder, B. (2016).
  [A Trainable Spaced Repetition Model for Language Learning](https://doi.org/10.18653/v1/P16-1174).
  Proceedings of the 54th Annual Meeting of the Association for Computational
  Linguistics, 1848–1858.** Peer-reviewed [full paper](https://github.com/duolingo/halflife-regression/blob/0041df0dcd436bf1b4aa7a17a020d9c670db70d8/settles.acl16.pdf),
  footnote 4 and Table 2. Half-life regression predicts the fraction of
  correct recalls of a word in a session. On two weeks of 12.9 million
  student-word traces, training on the first 90%, it beat Leitner on mean
  absolute error (0.128 vs 0.235) but trailed on AUC (0.538 vs 0.542).
  **Moderate** evidence that prediction error and ranking can disagree.
  **Weak** for a single partly correct exam response. Pooled language
  practice at the authors' research site, Duolingo. Ages unverified.
- **Wang, Y. & Heffernan, N. (2013).
  [Extending Knowledge Tracing to Allow Partial Credit: Using Continuous versus Binary Nodes](https://doi.org/10.1007/978-3-642-39112-5_19).
  Artificial Intelligence in Education, LNCS 7926, 181–188.**
  [Citation](https://github.com/ann1ejohansson/irtree/blob/a84951a90f325f120139514081a50c8fd556a87a/BJET-26/bib.bib#L785-L797)
  and [unreviewed abstract excerpt](https://github.com/Learning-Design-Alliance/learning-wiki/blob/2b58d73b04a73471e054372fe1113d8c29658a28/claims/ktpc-outperforms-okt.md#L35-L43)
  only. The excerpt favours partial-credit input over original knowledge
  tracing. Sample, setting, metric, effect, conflicts and primary text
  unverified. **None** for choosing a rating.
- **Anki contributors (2025). [Anki Manual, Studying, Answer Buttons](https://github.com/ankitects/anki-manual/blob/deee69c857fd6d5f55c12939d0797ddb2a36aced/src/studying.md#L61-L77).**
  **Open Spaced Repetition contributors (2026). [py-fsrs v6.3.4, Scheduler](https://github.com/open-spaced-repetition/py-fsrs/blob/v6.3.4/fsrs/scheduler.py#L699-L764).**
  Maintainer guidance and reference implementation. A partial that counts
  as failure in real use gets Again. Hard presupposes success and uses the
  recall branch on spaced reviews. The [core](../../packages/core/src/model/fsrs.ts)
  also uses this branch. **Strong** for semantics. Neither provides a
  learner sample or validates a criterion for automatic exam marking.
- **Open Spaced Repetition contributors (2026).
  [SRS Benchmark](https://github.com/open-spaced-repetition/srs-benchmark/tree/57c0b0700c8a63cc7b68ffb9c8270271db8fd021).**
  Maintainer benchmark on Anki users with chronological splits. Repeating
  [the #166 aggregation](166-fsrs-grades.md#evidence-against-assuming-two-grades-lose-nothing)
  on the published FSRS-6 short files gives lower mean log loss for four
  ratings (0.346036) than [collapsing Hard and Easy into Good](https://github.com/open-spaced-repetition/srs-benchmark/blob/57c0b0700c8a63cc7b68ffb9c8270271db8fd021/features/base.py#L206-L218)
  (0.350858). Only 471 of 9,999 shared collection IDs have equal review
  counts. Retaining extra distinctions may help. **Weak** for automation.
  Different evaluated sets, self-ratings and no partial-credit comparison.
  Training, ages, subjects and peer review unverified.

## Implications for the proposed decision

- **B24.** Keep the current proposal unchanged pending [#209](https://github.com/Mosaic-Labs-Dev/vanilla/issues/209).
  Make the existing separate-verdict requirement explicit for partials
  when recording a decision. An item pass is evidence to test. Do not
  infer it from the share, a total exam threshold, speed or missing flags.
  Leave any fitted mapping, discount and evidence requirement unset.
- **ADR-0077.** Add these alternatives to the validation plan if the
  proposal advances. No change to the proposed grade paths is needed.
  Keep an independently established failure even if help later yields
  credit. Missing timing alone does not invalidate clear retrieval evidence.
  Keep memory onset [C43](../parameters.md#c43) and rapid guesses
  [B4](../parameters.md#b4) separate.
- **Before [#167](https://github.com/Mosaic-Labs-Dev/vanilla/issues/167).**
  At [d7bb5ef](https://github.com/Mosaic-Labs-Dev/vanilla/tree/d7bb5ef),
  [rubric criteria](../../packages/core/src/queue/types.ts) describe full marks.
  The [marker](../../packages/core/src/marking/result.ts) and
  [attempt schema](../../packages/core/migrations/0002_sessions_attempts_marks.sql)
  lack a structured item pass rule, separate retrieval verdict and per-item
  assistance. Retain the rule, provenance, item evidence and deferral reason
  under [#244](https://github.com/Mosaic-Labs-Dev/vanilla/issues/244) for
  [replay](https://github.com/Mosaic-Labs-Dev/vanilla/issues/169). Preserve unknowns.

For [one learner](../decisions/0006-per-student-data-only.md), reserve later
independent, unaided, directly marked probes on the same items. Hold B6,
onset, ability and item difficulty treatment constant. Fit any discount
only on earlier paired probes by minimising squared error. For observed
binary outcomes y this gives `Σ[(y−D)(F−D)] / Σ[(F−D)²]` clipped to [0, 1].
Here D and F must themselves be forecasts made before the target response.
A zero denominator leaves the weight unidentified. Validate on still later
sessions, predicting before the answer. A difficult multistep response can
fail for reasons beyond recall. Evaluate those separately with ability and
recall together.

Compare paired loss and calibration by delay, format and assistance. Keep
the same targets after deferrals. Report missing probes, update coverage
over all eligible attempts and variation across sessions. Keep the baseline
for testing if evidence is sparse or unstable. Replay cannot recover
unasked questions. Test repeated picks and exam marks at equal study time
under [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md)
before changing selection.
