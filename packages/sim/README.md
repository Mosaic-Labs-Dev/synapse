# @synapse/sim

Simulated students for comparing question-selection rules before real use ([ADR-0055](../../docs/decisions/0055-simulate-before-shipping-selection-rules.md)). Development only; nothing here ships to students.

Each simulated student has a hidden ability, memory and focus. The selector sees only their answers and times, exactly as in real use, and runs the real core code (FSRS, the ability update, the score and pacing). On exam day we compute the marks the student would expect on a real past paper that the selector's weights didn't see.

- **Student models** (`src/students.ts`): matched, fast forgetter, slow forgetter, power-law memory, wrong prerequisites, different learner. Their spreads and shapes are guesses, marked in the code.
- **Rules** (`src/policies.ts`): random, FSRS due-only, old greedy, greedy without sampling, full rule version 0 and 1, and ablations.
- **Course**: an extracted map and tagged past papers, in the extraction's review markdown. Course files stay out of the repo; pass their paths.

```sh
npm run sim -- run --map path/to/course-map-for-review.md --papers path/to/full-run.md \
  --students 20 --days 3,21,90 --out results.jsonl
npm run sim -- report results.jsonl > report.md
```

Options: `--world evidence|run-001` (true-world values: `evidence`, the default, sets them from published data with sources in `src/students.ts`; `run-001` reproduces the first run's guesses), `--end-on-win` (end each session on a likely-right question, ADR-0005), `--models`, `--policies` (comma-separated, default all), `--breaks fixed|focus-model|none`, `--stop-rule` (student follows stop suggestions), `--sweep '{"lessonGain": 1}'` with `--sweep-name` to change a true value for a guess sweep, `--seed`.

What the simulator can't test, because every simulated student shares it, is listed in the scope document linked from issue #66.

Past runs and what they found are in [docs/evidence](../../docs/evidence/README.md), starting with [run 001](../../docs/evidence/simulator-run-001.md). Compare a new run against them.

## Reading paired comparisons

Run `npm run sim -- report first.jsonl second.jsonl` with compatible inputs. Each scenario groups one student model, exam horizon, break rule, stop setting, world, end-on-win setting and sweep name. Legacy rows with an unrecorded world or end-on-win setting stay separate from rows with explicit values.

- **Pairs** counts students with both policy results on the same held-out paper. Different students may have different papers. The summary table counts individual runs.
- **Incomplete** means at least one scenario has fewer than two pairs for that comparison. It has no paired interval, even if another scenario favours the rule.
- The reporter rejects a second observation for the same student, policy and scenario. The simulator appends to its output, so use a fresh path for each run. Keep course, seed and tunables consistent and give each sweep a distinct name. The rows omit seeds and raw override values.

Earlier combined sweep verdicts could depend on file order. See [the reproduction and recovery steps](../../docs/research/203-simulator-pairs.md) before citing them.
