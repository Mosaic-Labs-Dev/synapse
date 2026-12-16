# How many marking outcomes change the next pick?

[Issue #493](https://github.com/Mosaic-Labs-Dev/vanilla/issues/493) checks two claims in option 4 of [#487](https://github.com/Mosaic-Labs-Dev/vanilla/issues/487) (prepare one next question per possible outcome): that it costs "twice the generation cost" and has a "higher hit rate".

**Neither claim holds as stated.** In the simulator, the outcomes of one answer lead to 1.2 to 1.6 distinct next picks on average, not 2, and to at most 3. Preparing for every outcome only guarantees a hit if the Thompson draw ([ADR-0053](../decisions/0053-pick-by-sampling-uncertainty.md)) is stored and reused after the answer. With a fresh draw, a question prepared earlier is the next pick only 17 to 40% of the time, even when one is prepared for each outcome. So the choice of draw ([#490](https://github.com/Mosaic-Labs-Dev/vanilla/issues/490)) matters more than the number of outcomes.

These are simulator results under stated assumptions, not measurements of real students.

## Method

The run uses `packages/sim` with a new probe (`RunConfig.probe`, `packages/sim/src/next-pick-study.ts`). At each pick of a simulated run, before the hidden student answers, the probe applies each possible marking outcome to a **copy** of the selector's beliefs and asks the same rule for the next pick. The run itself is unchanged (tested).

- **Course:** the Electronics B map from extraction run 001 (521 items, 577 links) with the tagged parts of its six past papers from the same run (`--papers` input of simulator run 002); one paper is held out per student as the exam and the rest set the selector's mark weights. The course files are not in the repository.
- **Runs:** rule `full-v1`, world `evidence`, fixed breaks, ending on a win, 10 students each for the `matched` and `fast-forgetter` models, 3 and 21 days to the exam, seed 1. Every pick is measured at 3 days and every 4th pick at 21 days, to keep run time down.
- **Next pick:** compared by item, practice format and lesson format, at the same moment and focus as the pick (the minutes the answer takes are ignored).

### Question shapes and their outcomes

| Shape | Outcomes | Source of the structure |
|---|---|---|
| Binary, one item (multiple choice) | right, wrong | [ADR-0039](../decisions/0039-per-item-marking.md), [A14](../parameters.md#a14) |
| Free text, 2 or 3 rubric parts, one item | score 0, 1/n, …, 1 | [ADR-0039](../decisions/0039-per-item-marking.md); a partial score updates ability as in [C69](../parameters.md#c69) |
| Two items, each right or wrong | 4 | [ADR-0027](../decisions/0027-generate-questions-from-chosen-items.md); the second item is the best-scored other item at that pick |

A score of exactly 1 or 0 is an FSRS review; a partial score leaves memory alone, as [B24](../parameters.md#b24) defers ambiguous evidence. Confidence-scaled updates ([ADR-0043](../decisions/0043-scale-updates-by-marking-confidence.md)) are **not** simulated: [C29](../parameters.md#c29) is still TBD, so there is no rule to apply. They would add a continuous dimension, so the count of states is not finite, but the number of distinct next picks is still bounded by the candidates.

Outcome probabilities use the selector's own predicted chance right. For rubric parts they assume the parts are independent with that chance each; for two items, the two items are independent. Both are assumptions of this study.

### Measures

- **Distinct next picks (stored draw):** one random draw shared by every outcome, as if the draw were stored and reused. This is the number of questions to prepare so that one is always right, so it is the cost relative to preparing one.
  Here "stored" means **replaying the same random stream** for every outcome. [#490](https://github.com/Mosaic-Labs-Dev/vanilla/issues/490) (PR [#563](https://github.com/Mosaic-Labs-Dev/vanilla/pull/563)) shows this is not the same as storing a standard-normal draw per item: `PickView` draws lazily after the C39 guardrail, so a changed guardrail result can hand an item a different draw. The core selector can't yet take per-item draws, so this study can't measure that variant; it is the one to re-run once it can.
- **One prepared, stored draw:** the chance that the question prepared for the most likely outcome is the pick after the actual outcome.
- **One prepared, fresh draw:** the question is prepared from one draw for the most likely outcome; after the answer a new draw picks.
- **One per outcome, fresh draw:** a question is prepared from one draw for each outcome; after the answer a new draw picks.

## Results

Mean ± standard error over picks. Picks from one student are correlated, so the errors understate the spread. "Shares" are the percentage of picks with 1 / 2 / 3 distinct next picks.

### 3 days to the exam

| Model | Shape | Picks | Distinct next picks | Shares (%) | One prepared, stored | One prepared, fresh | One per outcome, fresh |
|---|---|---:|---|---|---|---|---|
| matched | binary | 229 | 1.26 ± 0.03 | 74 / 26 | 0.90 ± 0.01 | 0.26 ± 0.02 | 0.27 ± 0.02 |
| matched | 2 rubric parts | 229 | 1.55 ± 0.04 | 48 / 49 / 3 | 0.84 ± 0.01 | 0.28 ± 0.02 | 0.33 ± 0.02 |
| matched | 3 rubric parts | 229 | 1.59 ± 0.04 | 44 / 53 / 3 | 0.85 ± 0.01 | 0.35 ± 0.02 | 0.40 ± 0.02 |
| matched | two items | 218 | 1.35 ± 0.04 | 68 / 28 / 3 | 0.88 ± 0.01 | 0.19 ± 0.02 | 0.25 ± 0.02 |
| fast-forgetter | binary | 254 | 1.26 ± 0.03 | 74 / 26 | 0.91 ± 0.01 | 0.26 ± 0.02 | 0.28 ± 0.02 |
| fast-forgetter | 2 rubric parts | 254 | 1.52 ± 0.03 | 49 / 50 / 1 | 0.84 ± 0.01 | 0.30 ± 0.02 | 0.35 ± 0.02 |
| fast-forgetter | 3 rubric parts | 254 | 1.55 ± 0.03 | 46 / 53 / 1 | 0.86 ± 0.01 | 0.32 ± 0.02 | 0.35 ± 0.02 |
| fast-forgetter | two items | 244 | 1.34 ± 0.03 | 67 / 31 / 2 | 0.89 ± 0.01 | 0.23 ± 0.02 | 0.26 ± 0.02 |

### 21 days to the exam (every 4th pick)

| Model | Shape | Picks | Distinct next picks | Shares (%) | One prepared, stored | One prepared, fresh | One per outcome, fresh |
|---|---|---:|---|---|---|---|---|
| matched | binary | 413 | 1.21 ± 0.02 | 79 / 21 | 0.92 ± 0.01 | 0.23 ± 0.02 | 0.25 ± 0.02 |
| matched | 2 rubric parts | 413 | 1.58 ± 0.03 | 44 / 54 / 2 | 0.79 ± 0.01 | 0.27 ± 0.02 | 0.33 ± 0.02 |
| matched | 3 rubric parts | 413 | 1.62 ± 0.03 | 40 / 57 / 2 | 0.83 ± 0.01 | 0.32 ± 0.02 | 0.36 ± 0.02 |
| matched | two items | 410 | 1.33 ± 0.03 | 70 / 28 / 2 | 0.89 ± 0.01 | 0.21 ± 0.02 | 0.24 ± 0.01 |
| fast-forgetter | binary | 500 | 1.23 ± 0.02 | 77 / 23 | 0.92 ± 0.01 | 0.20 ± 0.02 | 0.21 ± 0.01 |
| fast-forgetter | 2 rubric parts | 500 | 1.55 ± 0.02 | 47 / 51 / 2 | 0.82 ± 0.01 | 0.22 ± 0.01 | 0.28 ± 0.01 |
| fast-forgetter | 3 rubric parts | 500 | 1.59 ± 0.02 | 43 / 54 / 3 | 0.85 ± 0.01 | 0.27 ± 0.01 | 0.33 ± 0.01 |
| fast-forgetter | two items | 498 | 1.33 ± 0.02 | 69 / 28 / 3 | 0.89 ± 0.01 | 0.17 ± 0.01 | 0.19 ± 0.01 |

## What this means for #487

- **Cost.** With a stored draw, covering every outcome costs 1.21 to 1.62 times one prepared question here, not twice. More outcomes do not mean more picks: a 3-part rubric has 4 outcomes but almost never more than 2 distinct next picks.
- **Hit rate with a stored draw.** One question prepared for the most likely outcome is already the next pick 79 to 92% of the time. Covering every outcome raises that to 100%, for the extra cost above.
- **Hit rate with a fresh draw.** A prepared question is usually wasted: 17 to 35% for one question, 19 to 40% even with one per outcome. Under fresh draws, option 4's "higher hit rate" is small, about 1 to 6 points over one question here.
- So option 4 only pays off together with a stored draw, which is #490's question. Whether reusing a draw keeps ADR-0053's exploration is not tested here.

## Limits

- Simulated students, one course, one rule (`full-v1`), two student models, ten students per cell. The hidden-world values are the simulator's `evidence` world, whose own sources and gaps are listed in `packages/sim/src/students.ts`.
- The rubric and two-item shapes are applied to the selector's single-item picks; the simulator does not generate multi-part or multi-item questions. Real outcome probabilities will differ from the independence assumption.
- Confidence-scaled updates are not included (C29 TBD).
- The next pick is taken at the same moment as the pick; the answer's minutes are ignored, which can matter near the end of a day's budget.
- Per student, this can be measured from logs once questions are prepared in advance (the issue's "could it be learned instead").

## Reproducing

From the repository root, with the course map and past-paper report as local files:

```ts
// next-pick.mts — run with: node --conditions=development --import tsx next-pick.mts MAP PAPERS DAYS STUDENTS EVERY
import { readFileSync } from "node:fs";
import { loadTunables } from "@synapse/core";
import { parsePapers, parseReviewMap } from "./packages/sim/src/course.ts";
import { runNextPickStudy, SHAPES, summarise } from "./packages/sim/src/next-pick-study.ts";

const [mapPath, papersPath, days, students, every] = process.argv.slice(2);
const map = parseReviewMap(readFileSync(mapPath!, "utf8"));
const course = { ...map, papers: parsePapers(readFileSync(papersPath!, "utf8"), map.items) };
const tunables = await loadTunables();
for (const model of ["matched", "fast-forgetter"] as const) {
  const cell = {
    model,
    daysToExam: Number(days),
    policy: "full-v1",
    breaks: "fixed",
    followStopRule: false,
    endOnWin: true,
    sweepName: "none",
  } as const;
  const config = { course, tunables, students: Number(students), seed: 1, kappa: 1, targets: [10] };
  const results = runNextPickStudy({ ...config, world: "evidence" }, [cell], Number(every));
  for (const { name } of SHAPES) console.log(model, name, summarise(results.get(name)!));
}
```

The tables come from `DAYS STUDENTS EVERY` = `3 10 1` and `21 10 4`.
