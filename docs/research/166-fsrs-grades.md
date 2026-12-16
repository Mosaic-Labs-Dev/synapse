# From an item mark to an FSRS rating

[Research question #166](https://github.com/Mosaic-Labs-Dev/vanilla/issues/166) · [Proposed ADR-0077](../decisions/0077-fsrs-review-grades.md) · [B24](../parameters.md#b24) · [Decision review #209](https://github.com/Mosaic-Labs-Dev/vanilla/issues/209)

**Test a binary baseline on existing memories.** A clear recall gets `good` and a clear failure gets `again`. A partial mark alone cannot distinguish effortful recall from incomplete retrieval. Keep the mark and defer the memory update when the evidence is ambiguous. This is a proposal for evaluation. None of the sources below validates an automatic four-grade conversion for exam questions.

## What counts as an observation?

Apply the rule to each directly tested rubric item ([ADR-0039](../decisions/0039-per-item-marking.md)). For example, an answer that recalls a formula and then fails to recall a required identity can yield `good` and `again` respectively. A combined half mark hides both observations.

| Evidence about this item | Candidate for [#167](https://github.com/Mosaic-Labs-Dev/vanilla/issues/167) |
| --- | --- |
| The rubric unambiguously shows unassisted recall or failure, such as full or zero credit on a direct recall task | Use `good` or `again` respectively, even without timing. Keep missing time distinct from zero. |
| Partial credit | Use an explicit rubric verdict on recall if available. Otherwise defer. A correct method with an arithmetic slip and a missing method can earn the same mark. |
| No mark, disputed judgement, help, a flagged guess or no direct test of the item | Defer. Preserve the observation and reason. Leave the prior memory, including its last review time, unchanged. |
| Time alone, or timing shared across several parts | Never infer a part's grade from it. Fast answers can be guesses and slow answers can include interruptions. |

Deferral can undercount practice and bias the sample toward straightforward questions. Keep uncertain cases available for replay. A marker's confidence concerns the mark, while a rating concerns the learner's retrieval. [C29](../parameters.md#c29) and [C69](../parameters.md#c69) address evidence for updating ability. Neither defines an FSRS grade. [C43](../parameters.md#c43) separately decides when to start a memory ([#205](https://github.com/Mosaic-Labs-Dev/vanilla/issues/205)).

## Why the distinction matters

The [selector](../../packages/core/src/selector/score.ts) projects both `good` and `again` for an existing memory. The [simulator](../../packages/sim/src/simulate.ts) uses the same binary split in `learnFromAnswer`. Its binary outcomes cannot establish a partial-credit rule. The [core](../../packages/core/src/model/fsrs.ts) already accepts all four grades.

A deterministic check on [816acca](https://github.com/Mosaic-Labs-Dev/vanilla/tree/816accaa7a6ecfb7edf398a65252d771eece02e3) starts with the same `good` review in each case and varies only the next grade. These are B6 predictions. No learner outcomes were measured. Choosing `hard` for a failed retrieval would produce a much longer stability in this example.

| Grade after three days | Stability in days | Predicted recall seven days later |
| --- | ---: | ---: |
| `again` | 0.637 | 0.684 |
| `hard` | 9.235 | 0.918 |
| `good` | 13.827 | 0.940 |
| `easy` | 23.883 | 0.962 |

Reproduce from the repository root with Node 24. The dates and retention argument follow the [FSRS tests](../../packages/core/test/fsrs.test.ts). The retention argument sets a due date only.

```sh
node --import tsx --input-type=module <<'JS'
import { Fsrs, loadTunables } from "./packages/core/src/index.ts";
const model = Fsrs.fromTunables(await loadTunables());
const first = model.review(undefined, "good", new Date("2026-01-01T09:00Z"), 0.9);
for (const grade of ["again", "hard", "good", "easy"]) {
  const next = model.review(first, grade, new Date("2026-01-04T09:00Z"), 0.9);
  console.log(grade, next.stability, model.recall(next.stability, 7));
}
JS
```

## Learning and testing an alternative

1. **Start with the same history.** Use only this learner's own scored attempts ([#93](https://github.com/Mosaic-Labs-Dev/vanilla/issues/93)) and observed timing ([#144](https://github.com/Mosaic-Labs-Dev/vanilla/issues/144)). Keep the memory start rule, B6 weights and ability estimator fixed across comparisons. Retain the original marks, model version, format, help and guess flags, missing timing and delays.
2. **Fit on earlier sessions.** Compare binary grades with a candidate that learns when to defer a very fast response, relative to the learner's earlier times for comparable formats and difficulty ([ADR-0014](../decisions/0014-confidence-signals.md), [ADR-0058](../decisions/0058-expected-time-per-question.md)). Select a candidate from observed times using earlier validation windows. Never use the current answer to set its own pace baseline. Leave [B4](../parameters.md#b4) and the minimum evidence required TBD pending [#168](https://github.com/Mosaic-Labs-Dev/vanilla/issues/168). Keep the binary baseline if timing is unavailable or evidence is sparse.
3. **Score before seeing the next answer.** Replay a later, untouched period in order. Use the same subsequent unassisted, directly marked recall tests for every candidate, even after a deferral. Predict success with ability and projected recall together ([ADR-0051](../decisions/0051-score-by-change-in-exam-day-marks.md)). An incorrect answer can also reflect question difficulty. Exclude ambiguous *targets* consistently and report their count.
4. **Report trade-offs.** Compare log loss, predicted versus observed success, update coverage and uncertainty by item, format and delay. Separate same-day repeats from delayed probes. Check multi-step questions separately. Historical replay reflects which questions the previous selector asked. Test downstream exam marks at equal study time across the student models in [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md) before changing selection.

## Evidence and limits

All sources accessed 2026-12-16. Ratings apply to the stated use. None supplies paired Synapse rubric marks, timings and later recall.

### Rating semantics

- **Anki contributors (2025). [Anki Manual, Studying, answer buttons](https://github.com/ankitects/anki-manual/blob/deee69c857fd6d5f55c12939d0797ddb2a36aced/src/studying.md#L61-L77).** Official product documentation. The manual permits Again and Good for incorrect and correct responses. Hard and Easy both require success. A partial response depends on the real task's criterion. **Strong for button meanings**, weak for automated marking. This is maintainer guidance for self-rated flashcards without a study sample or independent validation.
- **Open Spaced Repetition contributors (2026). [py-fsrs v6.3.4, Rating](https://github.com/open-spaced-repetition/py-fsrs/blob/v6.3.4/fsrs/rating.py) and [Scheduler](https://github.com/open-spaced-repetition/py-fsrs/blob/v6.3.4/fsrs/scheduler.py#L738-L764).** Primary implementation pinned by [B6](../parameters.md#b6). The scheduler accepts a rating, logs optional duration separately and uses the recall branch for Hard on spaced reviews. Same-day passes have a [stability floor](https://github.com/open-spaced-repetition/py-fsrs/blob/v6.3.4/fsrs/scheduler.py#L699-L716). **Strong for computation** from inspectable source and local reference tests. Maintainer code, no independent learner sample or score-to-grade calibration.

### Evidence against assuming two grades lose nothing

**Open Spaced Repetition contributors (2026). [SRS Benchmark](https://github.com/open-spaced-repetition/srs-benchmark/tree/57c0b0700c8a63cc7b68ffb9c8270271db8fd021), public technical benchmark.** The project reports chronological evaluation on Anki collections. Its [two-button mode](https://github.com/open-spaced-repetition/srs-benchmark/blob/57c0b0700c8a63cc7b68ffb9c8270271db8fd021/features/base.py#L206-L218) collapses Hard and Easy into Good. The authors also maintain FSRS. Peer review and learner ages are unverified.

Recomputing the unweighted mean of each collection's reported metrics gives the following. Lower values are better in both columns.

| Published result file | Collections | Evaluated reviews | Log loss | Binned RMSE |
| --- | ---: | ---: | ---: | ---: |
| `FSRS-6-short` | 9,999 | 349,923,850 | 0.346036 | 0.065335 |
| `FSRS-6-binary-short` | 9,999 | 350,321,860 | 0.350858 | 0.067063 |
| `LSTM-short-secs` | 10,000 | 519,296,315 | 0.313654 | 0.052153 |
| `LSTM-short-secs-duration` | 10,000 | 519,296,315 | 0.314024 | 0.051997 |

The four-grade FSRS file has lower mean loss. Only 471 of the 9,999 shared collection IDs have equal review counts between the FSRS files. [Outlier filtering](https://github.com/open-spaced-repetition/srs-benchmark/blob/57c0b0700c8a63cc7b68ffb9c8270271db8fd021/features/base.py#L398-L432) depends on first ratings. Even equal counts would not establish identical trials. The LSTM duration comparison gives mixed results across metrics and includes same-day targets, unlike the FSRS rows. Compare within each pair only. **Weak for choosing a mapping.** Self-reported distinctions may carry information. These artifacts cannot isolate the effect of buttons, establish that speed recovers those distinctions, or measure exam gains.

To check the arithmetic, use the four JSONL files from the pinned [result directory](https://github.com/open-spaced-repetition/srs-benchmark/tree/57c0b0700c8a63cc7b68ffb9c8270271db8fd021/result) in one directory and run this Python snippet there. This repeats the aggregation only. Training was not repeated.

```python
import json
from statistics import fmean

def summarise(name):
    with open(name + ".jsonl") as stream:
        rows = [json.loads(line) for line in stream]
    sizes = {r["user"]: r["size"] for r in rows}
    assert len(rows) == len(sizes)
    print(name, len(rows), sum(sizes.values()),
          *(round(fmean(r["metrics"][m] for r in rows), 6)
            for m in ("LogLoss", "RMSE(bins)")))
    return sizes

a = summarise("FSRS-6-short")
b = summarise("FSRS-6-binary-short")
assert a.keys() == b.keys()
print(sum(a[k] == b[k] for k in a))
summarise("LSTM-short-secs")
summarise("LSTM-short-secs-duration")
```

### Alternatives and transfer

- **Open Spaced Repetition contributors (2026). [Awesome FSRS](https://github.com/open-spaced-repetition/awesome-fsrs/blob/ca67af1b7e61874596fc68dde24fa3b2658f8d0e/README.md), Conspecto, Fluentish and Gnoseed entries.** This community catalogue reports three alternatives, respectively assigning Hard for partial credit, grading against personal and card speed, and using fixed time cutoffs. **Weak**, as these product descriptions include no controlled comparison or learner sample and may reflect vendor interests. Implementations were not independently verified. These are candidates to challenge, with no basis here for borrowing cutoffs.
- **Settles, B. & Meeder, B. (2016). [A Trainable Spaced Repetition Model for Language Learning](https://github.com/duolingo/halflife-regression/blob/0041df0dcd436bf1b4aa7a17a020d9c670db70d8/settles.acl16.pdf), Proceedings of the 54th Annual Meeting of the Association for Computational Linguistics, 1848–1858, §4.1, Table 2.** Peer-reviewed conference paper, conducted at Duolingo. On two weeks of 12.9 million student-word session traces, training on the first 90%, half-life regression yielded lower mean absolute error than Leitner (0.128 vs 0.235) but lower AUC (0.538 vs 0.542). The authors released code and data. Results were not rerun. **Moderate for evaluating prediction separately from ranking**, weak for transfer. The historical comparison concerns vocabulary practice across learners, predates FSRS-6 and does not estimate an individual exam learner's grade from latency.

### What response time can and cannot tell us

Both entries below use **abstracts only**. Participant counts, ages, materials for replication and conflicts of interest were not verified. Both are **weak for FSRS grading**.

- **Maddox, G. B., Pyc, M. A., Kauffman, Z. S., Gatewood, J. D. & Schonhoff, A. M. (2018). [Examining the contributions of desirable difficulty and reminding to the spacing effect](https://doi.org/10.3758/s13421-018-0843-3). Memory & Cognition, November.** Peer-reviewed journal article. Across three experiments on word lists, latency for detecting repetitions served as a proxy for reminding difficulty. The authors report spacing effects on final performance but found no modulation by that difficulty in this paradigm. Recognition of prior presentation differs from solving an exam problem. Do not equate time spent with future memory strength.
- **Rushkin, I., Chuang, I. & Tingley, D. (2018). [Modelling and Using Response Times in Online Courses](https://arxiv.org/abs/1801.07618v3). arXiv:1801.07618v3.** Preprint, peer review unverified. In self-paced online courses, learners who tended to take longer to submit had higher grades and completion rates. This observational comparison between people cannot identify an individual learner's effort on one item. Neither 2018 study tests modern FSRS.
