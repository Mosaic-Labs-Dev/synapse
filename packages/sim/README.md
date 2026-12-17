# @synapse/sim

Simulated students for comparing question-selection rules before real use ([ADR-0055](../../docs/decisions/0055-simulate-before-shipping-selection-rules.md)). Development only; nothing here ships to students.

Each simulated student has a hidden ability, memory and focus. The selector sees only their answers and times, exactly as in real use, and runs the real core code (FSRS, the ability update, the score and pacing). On exam day we compute the marks the student would expect on a real past paper that the selector's weights didn't see.

- **Student models** (`src/students.ts`): matched, fast forgetter, slow forgetter, power-law memory, wrong prerequisites, different learner. In the evidence world, forgetting comes from published fits ([C104](../../docs/parameters.md#c104), [C105](../../docs/parameters.md#c105), [research note](../../docs/research/176-forgetting-truth.md)); other spreads and shapes are guesses, marked in the code.
- **Rules** (`src/policies.ts`): random, FSRS due-only, old greedy, greedy without sampling, full rule version 0 and 1, and ablations.
- **Course**: an extracted map and tagged past papers, in the extraction's review markdown. Course files stay out of the repo; pass their paths.

```sh
npm run sim -- run --map path/to/course-map-for-review.md --papers path/to/full-run.md \
  --students 20 --days 3,21,90 --out results.jsonl
npm run sim -- report results.jsonl > report.md
```

Options: `--world evidence|run-001` (true-world values: `evidence`, the default, sets them from published data with sources in `src/students.ts`; `run-001` reproduces the first run's guesses), `--end-on-win` (end each session on a likely-right question, ADR-0005), `--models`, `--policies` (comma-separated, default all), `--breaks fixed|focus-model|none`, `--stop-rule` (student follows stop suggestions), `--sweep '{"lessonGain": 1}'` with `--sweep-name` to change a true value for a guess sweep, `--seed`.

`--marking-error '{"worded":{"falsePositive":0.1,"falseNegative":0.05}}'` adds model marking errors per practice format (#178): a wrong answer is marked right with chance `falsePositive`, a right one wrong with chance `falseNegative`, and formats left out are marked without error. Before memory onset, the expected gain from wrong answers scales with the chance of corrective feedback (1 minus the false-positive rate, C62). The app (selector update, reteaching, ending on a win) sees only the mark. There are no built-in rates while marking accuracy is researched (#164, #243), so sweep them. Run the same cells with the same seed once without the flag: the report then adds a "Marking errors" section with each rule's paired change in exam marks against error-free marking.

`--batch-sizes 1,3 --refill-at 0,1 --batch-mode write-time,show-time --latency '{"1":[0.2,0.3],"3":[0.5,0.8]}'` runs batched selection (#469, [ADR-0037](../../docs/decisions/0037-runtime-model-bursts.md)) for every combination of mode, batch size ([C28](../../docs/parameters.md#c28)) and refill point ([C27](../../docs/parameters.md#c27)). All four flags go together and none has a default; the simulator doesn't read C27 or C28 from `tunables.yaml`. `--latency` gives, for each batch size, a sample of minutes from the refill trigger until the batch is ready, resampled uniformly on its own random stream; give a measured sample, or draws from a distribution. A refill starts when the prepared questions left fall to the refill point, and each batch takes the rule's picks of distinct items from one scoring call. In `write-time` mode questions are shown in the order written; in `show-time` mode the rule picks among the prepared items with fresh scores when each question is shown. Choices the issue left open, each an untested assumption: every session starts with nothing prepared, so its first batch waits too; prepared questions left at the end of a session are discarded; the refill clock keeps running through breaks; waiting is neither work nor rest for focus; the student always waits and never quits; the stop rule uses the score from when the question was picked; and an end-on-win question needs no batch. Waiting counts toward study minutes, so batched and one-at-a-time runs have the same study time. Batches of 1 with refill point 0 and latency 0 in `write-time` mode give exactly the one-at-a-time results. Run the same cells once without the flags: the report then adds a "Batched selection" section with each rule's paired change in exam marks, mean waiting minutes, refills (AI turns), the share of shown questions that were stale (the item differs from the rule's pick at show time on posterior means, with no sampling noise) and the share of prepared questions never shown.

What the simulator can't test, because every simulated student shares it, is listed in the scope document linked from issue #66.

Past runs and what they found are in [docs/evidence](../../docs/evidence/README.md), starting with [run 001](../../docs/evidence/simulator-run-001.md). Compare a new run against them.

## Reading paired comparisons

Run `npm run sim -- report first.jsonl second.jsonl` with compatible inputs. Each scenario groups one student model, exam horizon, break rule, stop setting, world, end-on-win setting and sweep name. Legacy rows with an unrecorded world or end-on-win setting stay separate from rows with explicit values.

- **Pairs** counts students with both policy results on the same held-out paper. Different students may have different papers. The summary table counts individual runs.
- **Coverage** includes every scenario that contains either policy in a comparison. For example, adding a sweep of full v1 alone to a complete grid adds scenarios with no random results. They have insufficient pairs, so the comparison cannot pass. A sweep containing neither policy has no effect on that comparison. The reporter skips a comparison if either policy is absent from the entire input.
- **Insufficient pairs** means a scenario has fewer than two matches. It counts toward the total but has no paired interval.
- **Verdict** applies the requirement to beat the baseline under every student model ([ADR-0055](../../docs/decisions/0055-simulate-before-shipping-selection-rules.md)) to every scenario in the report. A measured tie or loss gives **does not pass** even when other scenarios have insufficient pairs. The heading also counts those gaps. With no ties or losses, the result is **incomplete** if any scenario lacks enough pairs and **PASSES** otherwise.
- The reporter rejects a second observation for the same student, policy and scenario. The simulator appends to its output, so use a fresh path for each run. Keep course, seed and tunables consistent and give each sweep a distinct name. The rows omit seeds and raw override values.

Earlier combined sweep verdicts could depend on file order. See [the reproduction and recovery steps](../../docs/research/203-simulator-pairs.md) before citing them.
