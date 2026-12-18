# How does starting a memory change what gets studied?

[Research #299](https://github.com/Mosaic-Labs-Dev/vanilla/issues/299), 16 December 2026. Keep [C43](../parameters.md#c43) unset. In this controlled comparison, starting a memory on the first graded attempt changed **2.25 of three choices** relative to waiting for clear recall. The first-attempt rule lost 0.1143 expected marks when recall was necessary and gained 0.0184 when failure with feedback left a trace. Adding one prerequisite reversed that small gain.

## Reproduce the comparison

Run the [paired test](../../packages/sim/test/onset-selection.test.ts) from the repository root with Node 24.

```sh
npm test -- packages/sim/test/onset-selection.test.ts --reporter verbose --silent=false
```

The [earlier diagnostic](205-memory-onset.md#controlled-examples) stopped at the first pick. Here each selected item receives the answer before the [shared scorer](../../packages/core/src/selector/score.ts) chooses again. Three already-taught items have the earlier fixture's fixed IRT mean 2, uncertainty 0.5 and difficulty zero. Ten days before study, one item had a clear Good, one a clear Again with feedback and one a lucky correct option. Cross all six assignments to A, B and C with all eight Good/Again sequences on days 0, 3 and 6. Each of the 48 cases has equal weight. This holds later verdicts fixed **by study slot**, whichever item is picked. They are scripted controls and have no estimated population frequencies.

- **Legacy** initializes on the first correct score, including luck, as in [both simulator updates](../../packages/sim/src/simulate.ts). **Recall** waits for an unaided Good. **Attempt** also accepts an initial Again. Both defer the lucky choice. All use the same subsequent [B24](../parameters.md#b24) grades and [FSRS implementation](../../packages/core/src/model/fsrs.ts). Legacy preserves the onset rule only.
- Limit selection to cards. Use mean scoring, neutral focus and speed, no switching or re-teaching time. [B3](../parameters.md#b3) gives three half-minute cards, **1.5 minutes per policy**. Ties retain item order A, B, C. Rotating the starting histories covers every position, while the linked comparison keeps the A to B edge fixed. These controls remove time and sampling differences. Study outcomes cannot change ability estimates here.
- On day 21 each case faces the same three held-out one-mark papers, one per item. The scorer sees equal weights. Average the three expected marks before differencing policies. Use every item, even if never selected. The forecast is IRT success times recall at the exam, with zero for missing memory as in [trueOwnChance](../../packages/sim/src/students.ts). This forecast excludes hypothetical future reviews even when the selector plans them.

## Separate the hidden learner from the policy

All rows are synthetic sensitivity cases. Each hidden rule applies to every policy's actual practice history. The first three reuse the respective onset definitions above. Under **ability**, hidden recall follows the recall rule but an item without a memory earns its IRT chance. This extreme control can make a new, decaying memory worse than no record. Relative to attempt, **power** replaces FSRS after each graded attempt with the simulator's [PowerLawMemory](../../packages/sim/src/students.ts), whose constants are guesses. **Gain** varies hidden ability under recall. It adds the expected card gain with IRT success alone during practice up to and including the first clear Good ([B9](../parameters.md#b9), [B22](../parameters.md#b22), [C62](../parameters.md#c62)). The linked control applies the prerequisite to selection and exam chances only. The full simulator also adjusts practice success for prerequisites.

Results use [C37](../parameters.md#c37) v1 with no prerequisites. Marks follow each policy's own choices. The last column gives mean paired differences and their full range across the 48 cases, in marks out of one.

| Hidden learner | Legacy | Recall | Attempt | Attempt − recall [min, max] |
| --- | ---: | ---: | ---: | ---: |
| Legacy | 0.5937 | 0.5493 | 0.4567 | −0.0926 [−0.2163, +0.1728] |
| Recall | 0.4306 | 0.4626 | 0.3484 | −0.1143 [−0.1781, −0.0144] |
| Attempt | 0.4703 | 0.5248 | 0.5432 | +0.0184 [−0.0554, +0.1859] |
| Ability | 0.7059 | 0.6828 | 0.7521 | +0.0692 [−0.0381, +0.1314] |
| Power | 0.5027 | 0.5170 | 0.5786 | +0.0616 [−0.0778, +0.2260] |
| Gain | 0.4341 | 0.4669 | 0.3498 | −0.1171 [−0.1836, −0.0144] |

| Policy | Slots differing from recall | Distinct items studied | Repeat slots | Matched Brier, hidden recall | Matched Brier, hidden attempt |
| --- | ---: | ---: | ---: | ---: | ---: |
| Legacy | 1.7917 | 1.75 | 1.25 | 0.2145 | 0.2684 |
| Recall | 0 | 1.50 | 1.50 | 0.1739 | 0.2435 |
| Attempt | 2.25 | 2.25 | 0.75 | 0.2019 | 0.2155 |

**Prediction depends on what gets practised.** For the same histories selected by recall, recompute every forecast p against hidden probability q. Expected Brier loss is q(1 − p)² + (1 − q)p². Lower is better. With legacy truth, attempt beats recall on their own paths (0.2057 vs 0.2376), yet loses on matched histories (0.2498 vs 0.2376). The command reports both losses, coverage, repeats, displaced slots and marks for every condition.

**Change one assumption.** With v0 projection and no links, attempt minus recall under hidden recall changes to +0.1563. Returning to v1 and requiring A for B in both scoring and exams ([A8](../parameters.md#a8), product of chances), the difference under hidden attempt becomes −0.0094. These are separate comparisons against the first table.

## Limits and next check

**Strong for the finite counterexample, none for real exam gains.** These are exhaustive paired ranges under scripted grades. There is no independent learner sample from which to infer a population interval. The test does not simulate ability-dependent answers, Thompson draws, fatigue, realistic study budgets or the full [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md) grid. Before adoption, test policy-dependent histories and independent paper rotations under [ADR-0101](../decisions/0101-simulator-intervals.md).

Under [#244](https://github.com/Mosaic-Labs-Dev/vanilla/issues/244), retain this learner's ordered per-item evidence of help, guessing, feedback, retrieval and deferral. Under [#167](https://github.com/Mosaic-Labs-Dev/vanilla/issues/167), freeze candidate rules before later sessions, replay the same histories and score later unaided probes including deferred items. Report missingness, calibration and paired uncertainty by session and item family. [ADR-0077](../decisions/0077-fsrs-review-grades.md) and [ADR-0087](../decisions/0087-memory-onset.md) remain proposals.
