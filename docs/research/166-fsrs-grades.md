# From an item mark to an FSRS rating

[Research question #166](https://github.com/Mosaic-Labs-Dev/vanilla/issues/166) · [Proposed ADR-0077](../decisions/0077-fsrs-review-grades.md) · [B24](../parameters.md#b24) · [Decision review #209](https://github.com/Mosaic-Labs-Dev/vanilla/issues/209)

**Test Good for clear unassisted recall and Again for clear failure on existing memories.** Anki defines these self-ratings. Translating automated marks into either rating and deciding when to defer are both team judgement, **unverified**. The benchmark below suggests self-ratings can carry information that two grades lose.

## What counts as an observation?

Apply the rule to each directly tested rubric item ([ADR-0039](../decisions/0039-per-item-marking.md)). An answer that recalls a formula and then fails to recall a required identity can yield `good` and `again` respectively. A combined half mark hides both observations.

| Evidence about this item | Candidate for [#167](https://github.com/Mosaic-Labs-Dev/vanilla/issues/167) |
| --- | --- |
| Missing or disputed mark, indirect test, or unknown evidence needed for a grade | Defer. Preserve the observation and reason. Leave the prior memory and last review time unchanged. |
| Direct recall rubric establishes failure, including failure despite a hint | Use `again`. An independent failed attempt before help still counts even if the learner later succeeds with help. Count the same failure once. |
| Direct rubric establishes unassisted recall without a guess signal | Use `good`. Success only after help does not establish unaided recall. Defer it unless the earlier failure is known. |
| Partial credit | Require a separate recall verdict under the same rules. Otherwise defer. A correct method with an arithmetic slip and a missing method can earn the same mark. |
| Multiple choice | A correct option alone is insufficient for `good`. Under [A1](../parameters.md#a1) a blind guess has probability 1/k of success (0.25 for four options). Require separate recall evidence, such as a rubric-checked unaided explanation. Evaluate a wrong option against the same failure criterion. |
| [Self-flagged guess](../decisions/0015-optional-guessing-toggle.md) or a future [B4](../parameters.md#b4) rapid-guess flag | Defer the guessed response whether right or wrong. A click without trying can be wrong even when the learner remembers. A separately established failed retrieval still gets `again`. |
| Missing time or time shared across several parts | Keep missing time distinct from zero. Never infer a part's grade from elapsed time alone. A clear verdict still counts without timing. |

A hint does not erase a demonstrated failure. Conversely, a wrong final result can reflect a slip or disengagement. Deferring a true failure can leave recall too high, while assigning every wrong guess `again` could underestimate recall. Compare these policies on later unaided tests, separating assisted and guessed cases. The reduced weight for suspected rapid guesses in [ADR-0014](../decisions/0014-confidence-signals.md) motivates testing deferral. It prescribes no FSRS grade. The baseline uses available flags only. Once a detector is available, the timing candidate defers flagged responses of both signs. The detector and minimum evidence remain open in [#168](https://github.com/Mosaic-Labs-Dev/vanilla/issues/168).

A marker's confidence concerns the mark, while a rating concerns the learner's retrieval. [C29](../parameters.md#c29) and [C69](../parameters.md#c69) address evidence for updating ability. Neither defines an FSRS grade. [C43](../parameters.md#c43) separately decides when to start a memory ([#205](https://github.com/Mosaic-Labs-Dev/vanilla/issues/205)).

### Missing observations

[The marking contract](../decisions/0074-marking-result.md) records per-item fractions, confidence, feedback and optional misconceptions. [Migration 0002](../../packages/core/migrations/0002_sessions_attempts_marks.sql) has an answer-level guessing field. Neither records a separate retrieval verdict, per-item assistance or the reason for deferral. Partial scores alone therefore defer today. Missing assistance data cannot certify an unaided response. [#244](https://github.com/Mosaic-Labs-Dev/vanilla/issues/244) tracks these inputs for [live updates](https://github.com/Mosaic-Labs-Dev/vanilla/issues/167) and [replay](https://github.com/Mosaic-Labs-Dev/vanilla/issues/169). Preserve unknowns on older attempts.

## Why the distinction matters

The [selector](../../packages/core/src/selector/score.ts) projects both `good` and `again` for an existing memory. The [simulator](../../packages/sim/src/simulate.ts) uses the same binary split in `learnFromAnswer`. Its binary outcomes cannot establish a partial-credit rule. The [core](../../packages/core/src/model/fsrs.ts) already accepts all four grades.

A deterministic check on [816acca](https://github.com/Mosaic-Labs-Dev/vanilla/tree/816accaa7a6ecfb7edf398a65252d771eece02e3) starts with the same `good` review in each case and varies only the next grade. These are B6 predictions. No learner outcomes were measured. Choosing `hard` for a failed retrieval would produce a much longer stability in this example.

| Grade after three days | Stability in days | Predicted recall seven days later |
| --- | ---: | ---: |
| Deferred (no review) | 2.3065 | 0.774 |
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
// A deferred attempt leaves ten days from the original review to the probe.
console.log("deferred", first.stability, model.recall(first.stability, 10));
for (const grade of ["again", "hard", "good", "easy"]) {
  const next = model.review(first, grade, new Date("2026-01-04T09:00Z"), 0.9);
  console.log(grade, next.stability, model.recall(next.stability, 7));
}
JS
```

### Could deferral lead to repeat picks?

Yes. The [selector](../../packages/core/src/selector/score.ts) projects a successful or failed review. A deferred attempt leaves that memory untouched, so the projected gain may still look attractive immediately afterward. In a synthetic check adapted from [the fading and fresh memory test](../../packages/core/test/score.test.ts), the same item won three consecutive picks when only the clock advanced. Projection v0 picked the fading item each time. With v1, the fresh item won each time. This establishes that repeats are possible. It cannot estimate their frequency under live changes in ability, focus, switching costs or sampling.

Reproduce on [d4c197d](https://github.com/Mosaic-Labs-Dev/vanilla/tree/d4c197d) with the same Node command as above. The three clock readings are synthetic inputs. No repeat limit is proposed.

```js
import { DEFAULT_OPTIONS, loadTunables, pickNext, settingsFromTunables } from "./packages/core/src/index.ts";
const settings = settingsFromTunables(await loadTunables());
const now = new Date("2026-12-01T09:00Z");
const items = new Map(["fading", "fresh"].map(id =>
  [id, { id, marks: 1, difficulty: 0, prerequisites: [], dependents: [] }]));
const beliefs = new Map([...items.keys()].map(id => [id, {
  ability: { mean: 2, uncertainty: 0.5 }, taught: true,
  memory: settings.fsrs.review(undefined, "good",
    id === "fading" ? new Date("2026-11-21T09:00Z") : now, 0.9),
}]));
for (const projection of ["v0", "v1"]) {
  const ctx = { items, beliefs, settings, speedFactor: 1, focus: { gain: 1, accuracy: 1 },
    examDate: new Date("2026-12-22T09:00Z"), random: Math.random,
    options: { ...DEFAULT_OPTIONS, sampling: "mean", projection } };
  for (const minute of [0, 1, 2]) {
    const at = new Date(now.getTime() + minute * 60000);
    console.log(projection, minute, pickNext({ ...ctx, now: at }).itemId);
  }
}
```

## Learning and testing an alternative

1. **Start with the same history.** Use only this learner's own scored attempts ([#93](https://github.com/Mosaic-Labs-Dev/vanilla/issues/93)) and observed timing ([#144](https://github.com/Mosaic-Labs-Dev/vanilla/issues/144)). Keep the memory start rule, B6 weights and ability estimator fixed across comparisons. Retain the original marks, model version, format, help and guess flags, missing timing and delays.
2. **Fit on earlier sessions.** Compare binary grades with a candidate that learns when to defer a very fast response, relative to the learner's earlier times for comparable formats and difficulty ([ADR-0014](../decisions/0014-confidence-signals.md), [ADR-0058](../decisions/0058-expected-time-per-question.md)). Select a candidate from observed times using earlier validation windows. Never use the current answer to set its own pace baseline. Leave [B4](../parameters.md#b4) and the minimum evidence required TBD pending [#168](https://github.com/Mosaic-Labs-Dev/vanilla/issues/168). Keep the binary baseline if timing is unavailable or evidence is sparse.
3. **Score before seeing the next answer.** Replay a later, untouched period in order. Use the same subsequent unassisted, directly marked recall tests for every candidate, even after a deferral. Predict success with ability and projected recall together ([ADR-0051](../decisions/0051-score-by-change-in-exam-day-marks.md)). An incorrect answer can also reflect question difficulty. Exclude ambiguous *targets* consistently and report their count.
4. **Report trade-offs.** Compare log loss, predicted versus observed success, update coverage and uncertainty by item, format and delay. Count immediate repeat picks after deferrals, time spent and items displaced in simulation. Check whether withholding ambiguous successes while counting clear failures shifts predictions downward. Separate same-day repeats from delayed probes. Check multi-step questions separately. Historical replay reflects which questions the previous selector asked. Test downstream exam marks at equal study time across the student models in [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md) before changing selection.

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

The four-grade FSRS file has lower mean loss. Across the 9,937 collection IDs with finite AUC in both FSRS files, mean AUC was **0.703435** for four grades and **0.684962** for two. Higher AUC indicates better ranking. Exclude non-finite AUCs only from this comparison. Only 471 of the 9,999 shared collection IDs have equal review counts between the FSRS files. [Outlier filtering](https://github.com/open-spaced-repetition/srs-benchmark/blob/57c0b0700c8a63cc7b68ffb9c8270271db8fd021/features/base.py#L398-L432) depends on first ratings. Even equal counts would not establish identical trials. The LSTM duration comparison gives mixed results across metrics and includes same-day targets, unlike the FSRS rows. Compare within each pair only. **Weak for choosing a mapping.** Self-reported distinctions may carry information. These artifacts cannot isolate the effect of buttons, establish that speed recovers those distinctions, or measure exam gains.

To check the arithmetic, use the four JSONL files from the pinned [result directory](https://github.com/open-spaced-repetition/srs-benchmark/tree/57c0b0700c8a63cc7b68ffb9c8270271db8fd021/result) in one directory and run this Python snippet there. This repeats the aggregation only. Training was not repeated.

```python
import json
from math import isfinite
from statistics import fmean

def summarise(name):
    with open(name + ".jsonl") as stream:
        rows = [json.loads(line) for line in stream]
    sizes = {r["user"]: r["size"] for r in rows}
    assert len(rows) == len(sizes)
    print(name, len(rows), sum(sizes.values()),
          *(round(fmean(r["metrics"][m] for r in rows), 6)
            for m in ("LogLoss", "RMSE(bins)")))
    auc = {r["user"]: r["metrics"]["AUC"] for r in rows if isfinite(r["metrics"]["AUC"])}
    return sizes, auc

a, four = summarise("FSRS-6-short")
b, two = summarise("FSRS-6-binary-short")
assert a.keys() == b.keys()
print(sum(a[k] == b[k] for k in a))
shared = four.keys() & two.keys()
print(len(shared), *(round(fmean(scores[k] for k in shared), 6) for scores in [four, two]))
summarise("LSTM-short-secs")
summarise("LSTM-short-secs-duration")
```

### Alternatives and transfer

- **Open Spaced Repetition contributors (2026). [Awesome FSRS](https://github.com/open-spaced-repetition/awesome-fsrs/blob/ca67af1b7e61874596fc68dde24fa3b2658f8d0e/README.md), Conspecto, Fluentish and Gnoseed entries.** This community catalogue reports three alternatives, respectively assigning Hard for partial credit, grading against personal and card speed, and using default time cutoffs that vary by deck type. **Weak**, as these product descriptions include no controlled comparison or learner sample and may reflect vendor interests. Implementations were not independently verified. These are candidates to challenge, with no basis here for borrowing cutoffs.
- **Settles, B. & Meeder, B. (2016). [A Trainable Spaced Repetition Model for Language Learning](https://github.com/duolingo/halflife-regression/blob/0041df0dcd436bf1b4aa7a17a020d9c670db70d8/settles.acl16.pdf), Proceedings of the 54th Annual Meeting of the Association for Computational Linguistics, 1848–1858, §4.1, Table 2.** Peer-reviewed conference paper, conducted at Duolingo. On two weeks of 12.9 million student-word session traces, training on the first 90%, half-life regression yielded lower mean absolute error than Leitner (0.128 vs 0.235) but lower AUC (0.538 vs 0.542). The authors released code and data. Results were not rerun. **Moderate for evaluating prediction separately from ranking**, weak for transfer. The historical comparison concerns vocabulary practice across learners, predates FSRS-6 and does not estimate an individual exam learner's grade from latency.

### What response time can and cannot tell us

The findings below come from **abstracts only**. Participant counts, ages, materials for replication and conflicts of interest remain unverified. All three are **weak for FSRS grading**. None of the abstracts reports a score-to-grade calibration for FSRS.

- **Maddox, G. B., Pyc, M. A., Kauffman, Z. S., Gatewood, J. D. & Schonhoff, A. M. (2018). [Examining the contributions of desirable difficulty and reminding to the spacing effect](https://doi.org/10.3758/s13421-018-0843-3). Memory & Cognition, 46(8), 1376–1388.** Peer-reviewed journal article. Across three experiments on word lists, latency for detecting repetitions served as a proxy for reminding difficulty. The authors report spacing effects on final performance but found no modulation by that difficulty in this paradigm. Recognition of prior presentation differs from solving an exam problem. Do not equate time spent with future memory strength.
- **Rushkin, I., Chuang, I. L. & Tingley, D. H. (2019). [Modelling and Using Response Times in Online Courses](https://doi.org/10.18608/jla.2019.63.10). Journal of Learning Analytics, 6(3).** Journal publication verified against [OpenAlex](https://openalex.org/W2784478250). Findings checked in the [preprint abstract](https://arxiv.org/abs/1801.07618v3). In self-paced online courses, learners who tended to take longer to submit had higher grades and completion rates. This observational comparison between people cannot identify an individual learner's effort on one item.
- **Mettler, E. W., Massey, C. M. & Kellman, P. J. (2016). [A comparison of adaptive and fixed schedules of practice](https://doi.org/10.1037/xge0000170). Journal of Experimental Psychology: General, 145(7), 897–917.** Peer-reviewed journal article. The [PubMed abstract](https://pubmed.ncbi.nlm.nih.gov/27123574/) reports that schedules adapted to accuracy and response time outperformed fixed schedules on immediate and delayed tests in two experiments. The second compared schedules copied from other participants to match average spacing. **Moderate for testing individual adaptation.** Together these inputs can help schedule practice. This comparison cannot isolate the contribution of timing over accuracy alone or identify an FSRS grade threshold.
