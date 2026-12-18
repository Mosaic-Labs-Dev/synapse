# What does a fixed-seed selector check catch?

[Research #517](https://github.com/Mosaic-Labs-Dev/vanilla/issues/517) supports a human decision before [#177](https://github.com/Mosaic-Labs-Dev/vanilla/issues/177). A changed output and a loss in exam marks are different observations. Test them separately.

## Comparison specified before measurement

Use the [two-paper simulator fixture](../../packages/sim/test/sim.test.ts#L15-L55), the evidence world, two students, four days, fixed breaks, full-v1, the six student models and seeds 3 and 5 from the [existing tests](../../packages/sim/test/sim.test.ts#L123-L169). Turn off the optional closing question. Pair by seed, scenario, student and paper. Require one complete, finite result per key.

Compare the incumbent with a reordered replay and with a selector that takes the lowest ranked candidate every time. Count choices with strictly lower scores. Compare canonical exact outcomes against a test for a loss in mean exam marks within each seed and model. Report the exclusive tolerance boundary for each loss, without fitting a threshold to the observed results. Keep computation time separate from end-to-end runtime.

## Result on a328603

**Use an exact change flag with a human explanation** under [proposed ADR-0137](../decisions/0137-selector-controls.md). Reordered execution matched all 24 rows. Taking the last of [descending scores](../../packages/core/src/selector/score.ts#L183-L190) picked a strictly lower score on 662 of 662 decisions and changed all 24 rows. A mean-loss rule with zero tolerance detected 11 of 12 model and seed combinations. Any nonnegative tolerance misses at least one.

For each two-paper comparison, the last two columns are lowest-ranked minus incumbent. Values shown to four decimals. A strict rule flags a loss L exactly when 0 ≤ tolerance < L. Any positive tolerance below the smallest loss still flags the same eleven cells. A rule that flags the whole grid on any loss therefore catches this run even though it misses one changed cell.

| Seed | Student model | Incumbent exam marks | Change in marks | Change in minutes |
| --- | --- | ---: | ---: | ---: |
| 3 | Matched | 70.1864 | −46.7350 | +142.1286 |
| 3 | Fast forgetter | 80.7518 | −80.7518 | +95.9091 |
| 3 | Slow forgetter | 57.2831 | −4.9715 | −10.8171 |
| 3 | Power law | 86.3538 | −39.3295 | +134.4742 |
| 3 | Wrong prerequisites | 59.4622 | −42.4115 | +272.6884 |
| 3 | Different learner | 34.1061 | −11.1937 | +65.0869 |
| 5 | Matched | 70.3044 | −31.4695 | +110.3920 |
| 5 | Fast forgetter | 32.9882 | +7.6807 | +268.2973 |
| 5 | Slow forgetter | 64.2222 | −19.4115 | +43.6340 |
| 5 | Power law | 76.9971 | −65.3399 | +113.9802 |
| 5 | Wrong prerequisites | 33.6308 | −9.0868 | +25.4205 |
| 5 | Different learner | 55.7802 | −6.1091 | +37.5112 |

The fast forgetter’s incumbent mean changed from 80.7518 to 32.9882 across seeds. [Changing the seed](../../packages/sim/src/experiment.ts#L74-L111) changes the course difficulties and students. That spread says little about repeating identical inputs. The positive mark difference at seed 5 came with 268 extra minutes. The [loop](../../packages/sim/src/simulate.ts#L144-L189) checks time before it starts another question. A long final question can overshoot the budget. A low-ranked choice is deliberately bad by the selector’s own score, but final outcomes have no guaranteed direction.

## Reproduction and limits

Mosaic Labs contributors (16 December 2026), [Vanilla simulator](https://github.com/Mosaic-Labs-Dev/vanilla/tree/a328603/packages/sim) and [manual comparison](517-selector-controls.mjs). Source inspected and measured on Linux x86-64, four CPUs of quota, Node 24.22.3. Use a clean build on the study branch.

```sh
npm run build
node --experimental-test-module-mocks docs/research/517-selector-controls.mjs
```

The script reads only the two literal fixtures. It runs the real selector, then reverses the cell order and output rows. The process-local Node test double takes the last ranked candidate in the third run, scoring once per decision. It never changes a file. Unlike [the regular report](../../packages/sim/src/report.ts#L47-L99), this comparison includes seed in the key and rejects missing, duplicate or mismatched paper rows. It checks finite exam marks, minutes, question, lesson and review counts. These five fields in canonical order form the fingerprint. A behaviour change outside those fields or in another course may be invisible.

The observed SHA-256 was `f0e10633ef564fe8d1c09618c1b37ce675a81f46c79e79e770488db7825c3c00` for both incumbent and reordered control and `5148d198a1dfb922bb6994dc0e8a91f455552f145421adab795b455cc81a8622` for the degraded run. Record the input revision, Node version and platform with any reviewed reference. Compare changed fields before replacing it. Floating-point or intentional changes can also trigger a review. The probe prints fingerprints and tests its own controls. It installs no gate.

**Runtime.** Five fresh local processes took 1,376, 1,451, 1,307, 1,459 and 1,353 ms from launch through exit, excluding installation and build. Median inner times for the three successive grids were 505, 412 and 68 ms. Run order and warm caches affect these figures. All fingerprints repeated. The following successful GitHub Actions jobs on ubuntu-latest were inspected on 16 December 2026. They give context for the existing workload. None ran the probe.

| Check job | Total seconds | Test step seconds |
| --- | ---: | ---: |
| [153796139002](https://github.com/Mosaic-Labs-Dev/vanilla/actions/runs/49903308329/job/153796139002) | 46 | 12 |
| [153790952902](https://github.com/Mosaic-Labs-Dev/vanilla/actions/runs/49901899665/job/153790952902) | 36 | 8 |
| [153782598721](https://github.com/Mosaic-Labs-Dev/vanilla/actions/runs/49899613279/job/153782598721) | 50 | 14 |
| [153773397330](https://github.com/Mosaic-Labs-Dev/vanilla/actions/runs/49897108898/job/153773397330) | 34 | 9 |
| [153770401730](https://github.com/Mosaic-Labs-Dev/vanilla/actions/runs/49896294271/job/153770401730) | 51 | 13 |

**Time recommendation for [#651](https://github.com/Mosaic-Labs-Dev/vanilla/issues/651).** Provisionally allow five seconds for the built comparison alone, borrowing the existing Node test timeout confirmed in the [locked Vitest 5.1.2 distribution](../../package-lock.json#L4146-L4149), in `dist/chunks/index.6pLw0FLK.js` at line 9315. This is team judgement, unverified on hosted runners. [Concurrent failures #208](https://github.com/Mosaic-Labs-Dev/vanilla/issues/208) exceeded that allowance on another workload. Treat expiry as inconclusive. Measure under hosted load and decide the whole job budget separately before #177.

**Confidence.** Strong for these synthetic controls on this machine. Weak for hosted cost. No estimate of real student benefit or false alarms across releases. The [first](../evidence/simulator-run-001.md) and [second](../evidence/simulator-run-002.md) historical studies changed the simulated world. They cannot supply a noise threshold. Use [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md) and the separate [paired interval proposal](../decisions/0101-simulator-intervals.md) for policy verdicts.
