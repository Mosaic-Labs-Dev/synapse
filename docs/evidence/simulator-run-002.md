# Simulator run 002: rerun in a world set from published data

- **Date:** 2026-12-15
- **Code:** branch `feat/73-recalibrate-sim` (#76), with `--world evidence --end-on-win`
- **Builds on:** [run 001](simulator-run-001.md): same course, same rules, 16 students per cell, same seeds
- **Status:** second evidence. Better grounded than run 001 but still **provisional** (see caveats). No ADR was changed because of this run.
- **Full tables:** [main grid](simulator-run-002/report-main.md), [sweeps](simulator-run-002/report-sweeps.md), [breaks and stop rule](simulator-run-002/report-pacing.md)

## What changed from run 001

The simulated world (what students are really like) now takes its values from data where any exists. The selector's own settings did **not** change, so this run also tests how the selector copes when its guesses are wrong.

| True-world value | Run 001 | Run 002 | Source |
| --- | --- | --- | --- |
| After a text lesson | +0.3 logits | first-try accuracy brought to the student's post-instruction level: mean 65%, student SD 0.7 logits | Koedinger et al. 2023, [doi:10.1073/pnas.2221311120](https://doi.org/10.1073/pnas.2221311120); MATHia replication, [ERIC ED675636](https://files.eric.ed.gov/fulltext/ED675636.pdf) |
| Learning step per question | 0.1 logits | 0.09 to 0.48, drawn log-uniformly per student | same two |
| Wrong answer with feedback | half a right answer | same as a right answer | Rowland 2014, [doi:10.1037/a0037559](https://doi.org/10.1037/a0037559) |
| Noise in difficulty estimates | SD 0.5 (r ≈ 0.89) | SD 1.17 (r ≈ 0.65) | Kolesnikova et al. 2026, [arXiv 2605.18562](https://arxiv.org/abs/2605.18562) |
| Noise in answer times | log SD 0.3 | log SD 1.45 | [arXiv 1801.07618](https://arxiv.org/abs/1801.07618) |
| Fatigue | B14 to B16 guesses | none, because no per-minute data was found; run 001's values become a sweep | #72 |

Two other fixes: the ADR-0065 ablation now keeps lessons (run 001's version removed them), and sessions end on a win (ADR-0005).

## Results

Exam marks out of 100 at 21 days:

| Student model | Random | FSRS due-only | Old greedy | Full rule (v1) |
| --- | --- | --- | --- | --- |
| different-learner | 3.1 | 3.4 | 0.8 | 21.8 |
| fast-forgetter | 3.5 | 4.4 | 1.1 | 25.4 |
| matched | 2.9 | 3.3 | 1.7 | 22.4 |
| power-law-memory | 3.0 | 4.0 | 0.8 | 27.5 |
| slow-forgetter | 1.9 | 4.1 | 1.0 | 22.9 |
| wrong-prerequisites | 2.1 | 4.2 | 1.0 | 23.6 |

The full rule averages 6.9 marks at 3 days, 23.9 at 21 days and 31.7 at 90 days. In run 001 it reached about 2 to 10.

| Question | Run 001 (better / worse, of 18 cells) | Run 002 | Reading |
| --- | --- | --- | --- |
| ADR-0051 beats random | 14 / 0 | 17 / 0 | Holds. The one tie is a 3-day cell. |
| ADR-0051 beats FSRS due-only | 16 / 0 | **18 / 0, passes** | Holds, at about 6 to 8 times the marks. |
| ADR-0051 beats old greedy | 17 / 0 | **18 / 0, passes** | Holds. Old greedy keeps to very few items (0.2 hops). |
| C37 v1 beats v0 | 11 / 1 | 12 / 0 | Holds from 21 days on. Ties at 3 days. |
| ADR-0053 Thompson sampling | 0 / 4 | **10 / 0** | **Reversed.** With realistic noise in difficulty estimates and times, sampling helps. |
| ADR-0052 prerequisite credit | 8 / 0 | 12 / 0 | Holds, by more. |
| ADR-0065 teaching and switching costs | 7 / 0 (flawed test) | **0 / 4** | **Reversed.** With the fair ablation, counting these costs never helps, and it loses 3 to 5 marks at 90 days. |
| ADR-0066 per-format gains | 1 / 0 | 14 / 0 | Helps, but the test is circular: the true world uses the same format multipliers the selector assumes, because no data separates formats. |

Sweeps (matched students, 21 days, full rule; 22.4 marks with the evidence values):

| Unverified true value | Low | High | Full rule still beats FSRS due-only? |
| --- | --- | --- | --- |
| Post-lesson first-try accuracy | 45%: 15.2 | 55%: 19.9; 75%: 28.8 | Yes, at every value |
| Learning step | 0.09: 20.8 | 0.48: 25.4 | Yes |
| Share of learning from a wrong answer | 0.5: 21.8 | – | Yes |
| Fatigue as in run 001 | 18.2 | – | Yes |

Breaks and stopping (matched students, 21 days, full rule):

- With no true fatigue: no breaks gives 23.0, fixed 25/5 breaks 22.4 and the focus model 20.7. With run 001's fatigue: fixed breaks 18.2, the focus model 16.9, no breaks 15.8. The focus model (ADR-0060) loses to fixed breaks in both worlds.
- Following the stop rule (ADR-0054) cuts minutes by about 5% and marks by about 12%. It still fails its bar.
- Ending on a win: 77 to 90% of sessions now end on a correct answer, against about 10% in run 001.

## What this means (for discussion, nothing decided)

1. **Robust:** the ADR-0051 score, the v1 projection and prerequisite credit beat the baselines in every world tried, including when the selector's own values are wrong.
2. **Changed with better data:** Thompson sampling now helps, and teaching and switching costs now hurt. The likely reason for the costs result is that the selector's lesson gain (B20 = 0.3) is far below the evidence. The selector already underrates lessons, and the extra lesson cost makes it avoid them even more. That points at the selector's B20, not at the idea behind ADR-0065. To test it, set the selector's B20 from the same evidence, or learn it per student, and rerun.
3. **Still failing:** focus-model breaks (ADR-0060) and the stop rule (ADR-0054).
4. **Calibration:** the selector's predicted chance of a right answer is off by about 0.2 to 0.29 on average. That is the cost of wrong settings. The fix that comes from data is to learn B20 and the learning step per student.

## Caveats

1. The post-lesson level comes from fine-grained tutor steps. Multi-step exam questions are probably harder after one lesson (**unverified**). The 45% sweep shows how big that risk is.
2. Accuracy before any teaching, daily study minutes and skipped days are still guesses (#73).
3. In the true world, format multipliers, lesson and re-teach minutes, and hop costs are still the selector's own guesses. So the tests of ADR-0065 and ADR-0066 are partly circular.
4. Assumptions every student shares can't be tested here: that practice transfers to the exam, that marking is right, and that generated questions are valid.
5. 16 students per cell.

## Reproduce

```sh
git checkout feat/73-recalibrate-sim   # or main once #76 merges
npm install
npm run sim -- run --map <course-map-for-review.md> --papers <full-run.md> \
  --students 16 --days 3,21,90 --end-on-win --out main.jsonl
npm run sim -- run --map ... --papers ... --models matched --days 21 --students 16 --end-on-win \
  --sweep '{"lessonTargetLogit":-0.2}' --sweep-name "post-lesson 45%" --out sweeps.jsonl
npm run sim -- report main.jsonl > report.md
```

The per-run results (about 2 MB) stay out of the repo because they name the course's past papers. They are kept with the project's files (`simulator-results/run-002/`).
