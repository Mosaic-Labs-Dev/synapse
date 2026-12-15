# Simulator run 001: first comparison of selection rules

- **Date:** 2026-12-15
- **Code:** `main` at 00de6da (`packages/sim`, added in #67), calling the real core code: FSRS-6 (#58), ability update (#60, ADR-0071), selector score (#62, ADR-0072), pacing and focus model (#64)
- **Status:** first evidence. **Provisional**: the simulated world rests on guessed values (below), and students learned far too little in it. No ADR was changed because of this run.
- **Full tables:** [main grid](simulator-run-001/report-main.md), [guess sweeps](simulator-run-001/report-sweeps.md), [breaks, focus and stop rule](simulator-run-001/report-pacing.md)

This is the first test of the selection model under [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md). It is kept so later simulators can compare against it and see what changed. Read the caveats before quoting a number.

## Setup

- **Course:** one real course (a university electronics module): an extracted map of 521 items and 577 prerequisite links, and 6 past papers tagged with items. The course files are not in this repo (they belong to a team member's course); the run takes their paths.
- **Exam weights:** Dirichlet shares (ADR-0059, kappa = 1 paper) from 5 papers. Exam-day marks are scored on the 6th, held-out paper (a different one for each student, rotating).
- **Students:** 16 per cell, six student models (`packages/sim/src/students.ts`): matched (the selector's own assumptions are true), fast forgetter (stability x2 faster decay), slow forgetter (x0.5), power-law memory (ACT-R style, not FSRS), wrong prerequisites (the map's links are partly wrong for this student), different learner (true learning values drawn far from the selector's).
- **Time:** 3, 21 and 90 days to the exam. About 45 minutes a day with day-to-day spread and some skipped days.
- **Rules compared:** random, FSRS due-only, old greedy (weight x mastery gain / time), greedy without sampling, full rule v0 and v1 (C37), and ablations: no prerequisite credit (ADR-0052), no teaching and switching costs (ADR-0065), flat format gains (ADR-0066).
- **Comparisons:** paired (same students, same random numbers), 95% intervals. A rule "passes" only if it is better or tied in every cell.
- **Size:** 2,592 runs in the main grid, 864 in the guess sweeps, 192 for breaks and stop rule.

## Results

| Question | Better / worse (of 18 cells) | Reading |
| --- | --- | --- |
| ADR-0051 score beats random | 14 / 0 | Never worse. Ties at 3 days. |
| ADR-0051 beats FSRS due-only | 16 / 0 | Never worse. |
| ADR-0051 beats old greedy | 17 / 0 | Never worse. |
| C37 v1 (rollout) beats v0 | 11 / 1 | Helps from 21 days; the one loss is at 3 days. |
| ADR-0053 Thompson sampling beats point estimates | 0 / 4 | Never better. Sampling made more map hops (about 2.2 against 1.2). |
| ADR-0052 prerequisite credit helps | 8 / 0 | Helps, most at 90 days. |
| ADR-0065 teaching and switching costs help | 7 / 0 | **Flawed test**: switching costs off also removed lessons for untaught items. Needs rerunning. |
| ADR-0066 per-format gains help | 1 / 0 | No clear effect. |

Breaks and stopping (matched students, 21 days, full v1):

- Focus-model breaks (ADR-0060) did no better than fixed 25/5 breaks or no breaks. With no true fatigue they cost about 0.65 marks; under strong fatigue they did worse than fixed breaks.
- Following the stop rule cut study time by about 6% and marks by about 17%. It fails the bar (under 1% marks lost for at least 10% less time).
- Only about 10% of sessions ended on a correct answer; end-on-a-win was not implemented in this run.

Guess sweeps (matched students, 21 days, full v1; baseline 4.58 marks):

| True value changed | Low | High |
| --- | --- | --- |
| Lesson gain B20 (0.3 logits) | 0.1: 3.93 | 0.5: 5.34; 1.5: 15.53 |
| Question gain delta B9 (0.1) | 0.03: 4.01 | 0.3: 5.65 |
| Wrong-answer share C62 (0.5) | 0: 4.15 | 1: 4.81 |
| Expertise reversal C63 | none: 4.71 | double: 4.65 |

Lesson gain dominates everything else. With it at 1.5, the full rule beat FSRS due-only by 14 marks and the ADR-0065 and ADR-0066 tests passed, so several verdicts depend on a guessed value.

## Caveats

1. **The world was too harsh.** Simulated students reached only about 2 to 10 marks out of 100 after up to 60 hours. Real students do far better, so absolute marks mean nothing and differences between rules may be distorted. The likely cause is lesson gain B20: after a lesson the first-try accuracy was far below the roughly 65% seen after instruction in tutor data (Koedinger et al. 2023, [doi:10.1073/pnas.2221311120](https://doi.org/10.1073/pnas.2221311120)).
2. **Guessed values.** The true world used these guesses, all marked as such in `docs/parameters.md` or the sim code: B20, B9, C62, C63, B14 to B16 (focus), C52, C60, C43, and the student population (starting ability mean -1, spreads of 0.5 and 0.8 logits, difficulty-estimate noise 0.5, answer-time spread, minutes per day, skip rate). Each driving value has a research issue: #68 (B20), #69 (B9), #70 (C62), #71 (C63), #72 (focus), #73 (simulated students).
3. **Shared assumptions can't be tested.** Every simulated student shares the selector's view that practice transfers to the exam, that items are independent apart from the map, that marking is correct and generated content is valid. The simulator can't find errors there.
4. **Not tested:** ADR-0058 (speed estimate) and the ADR-0059 weighting rule against alternatives.
5. **Small n.** 16 students per cell; several "ties" have wide intervals.
6. **Picker calibration:** predicted against true chance of a correct answer was off by about 0.2 to 0.27 on average for the full rule.

## What builds on this

The next run should: set world values from the research issues above; fix the ADR-0065 ablation so lessons stay when costs are off; add end-on-a-win; then rerun the same grid and compare against these tables.

## Reproduce

```sh
git checkout 00de6da
npm install
# main grid (all policies, fixed breaks)
npm run sim -- run --map <course-map-for-review.md> --papers <full-run.md> \
  --students 16 --days 3,21,90 --out main.jsonl
# one guess sweep, e.g. lesson gain 1.5
npm run sim -- run --map ... --papers ... --models matched --days 21 --students 16 \
  --sweep '{"lessonGain":1.5}' --sweep-name "lesson gain 1.5" --out sweep.jsonl
# breaks: --breaks fixed|focus-model|none, and --stop-rule
npm run sim -- report main.jsonl > report.md
```

The per-run results (JSON lines, about 1.8 MB) are not in the repo because they name the course's past papers. They are kept with the project's files (`simulator-results/raw-results-2026-12-15.tar.gz`); ask the team for them.
