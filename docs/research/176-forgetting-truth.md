# Forgetting in the simulated students

[Issue #176](https://github.com/Mosaic-Labs-Dev/vanilla/issues/176) · [Epic #85](https://github.com/Mosaic-Labs-Dev/vanilla/issues/85) · [C104](../parameters.md#c104) · [C105](../parameters.md#c105) · [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md)

**The evidence world now forgets with sourced values.** The fast and slow
forgetters take their rates from per-user FSRS-6 fits to 9,999 Anki users.
The guessed power-law memory is replaced by the ACT-R activation model that
Pavlik and Anderson fitted to a two-session vocabulary experiment. Run 001
keeps its old guessed memories so its results stay reproducible.

Both sources are flashcard or vocabulary data. Neither measures forgetting of
exam skills such as solving a circuit, so both stay **unverified** for our
material. They replace guesses with the closest published fits, not with
ground truth.

## Fast and slow forgetters (C104)

`ScaledFsrsMemory` runs the default FSRS-6 student ([B6](../parameters.md#b6))
on a clock that is `rate` times as fast. Run 001 used rates 2 and 0.5, chosen
by hand.

The open-spaced-repetition
[srs-benchmark](https://github.com/open-spaced-repetition/srs-benchmark/tree/57c0b07)
publishes FSRS-6 weights fitted separately to each of 9,999 Anki users
(`result/FSRS-6-short.jsonl`, commit 57c0b07). Quantiles across users:

| Weight | Meaning | p10 | p25 | p50 | p75 | p90 | Our default (B6) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| w0 | First stability after Again (days) | 0.053 | 0.111 | 0.219 | 0.59 | 1.952 | 0.212 |
| w2 | First stability after Good (days) | 0.518 | 1.292 | 3.121 | 8.496 | 24.956 | 2.3065 |
| w20 | Decay | 0.1 | 0.108 | 0.18 | 0.28 | 0.408 | 0.1542 |

The recency-weighted result file gives similar quantiles.

Scaling time by r divides every stability by r, so a user whose w2 is
2.3065 / r is matched exactly on that weight. The fast forgetter is the
25th-percentile user (r = 2.3065 / 1.292 ≈ **1.79**) and the slow forgetter
the 75th-percentile user (r = 2.3065 / 8.496 ≈ **0.27**).

Why the quartiles and not a wider spread: they mark a typical fast and slow
user, as run 001's labels intended. The 10th and 90th percentiles would give
rates of 4.45 and 0.092, which are extreme cases worth a sweep, not the main
grid. The median user is slower to forget than our default (r ≈ 0.74), so
the matched student is itself on the fast side of Anki users.

Limits:

- Scaling time matches w2 only. The user's other weights, including the
  decay w20, are matched only approximately.
- Anki users choose to study and self-grade. Selection and grading habits
  shape these fits.
- These are cards, not exam skills.

## Activation memory (C105)

Run 001's `PowerLawMemory` used decay 0.3, threshold −0.88 and noise 0.4,
all guesses. It is replaced in the evidence world by the model from Pavlik
and Anderson,
["An ACT-R model of the spacing effect"](https://www.gwern.net/docs/www/act-r.psy.cmu.edu/f4b85d71f1bd93309c094119607097a071bb09e3.pdf)
(ICCM 2003). Each practice leaves a trace. Activation is
m = ln Σ t<sub>i</sub><sup>−d<sub>i</sub></sup>, with t in seconds since trace
i. A trace's decay is set when it is made, from the activation at that
moment: d = c·e<sup>m</sup> + a. Practice while memory is still strong
therefore decays faster, which is the spacing effect. Recall is
1 / (1 + e<sup>(τ − m)/s</sup>). Time between sessions counts h times as much
as time within one.

| Value | Meaning | Fitted |
| --- | --- | --- |
| a | Decay intercept | 0.167 |
| c | Decay scale | 0.232 |
| τ | Recall threshold | −0.669 |
| s | Noise | 0.252 |
| h | Weight of time between sessions | 0.031 |

The fit: 40 adults with no Japanese learned 104 Japanese-English pairs. The
first session varied repetitions (1 to 8) and spacing (2 to 98 trials). The
second session, 1 or 7 days later, tested each pair. Across 162 data points
the model reached RMSD .046 and r² .971 (Table 1 and text). The authors
also fitted Glenberg (1976) with different values; those are not used here.
A later journal version
([Pavlik & Anderson 2005](https://doi.org/10.1207/s15516709cog0000_14)) refits
the model; its values were not checked and are not used.

How the simulator applies it:

- The simulator holds one session a day, so two moments on different days
  have a between-session gap and count h times their clock time. Moments on
  the same day count in full.
- Grades do not change the memory, as in the paper, where each practice adds
  a trace whatever the answer.
- A trace made at the same instant as a query is not yet counted.

A quick check of the shape, for one item:

| Practice | Recall 1 day later | Recall 7 days later |
| --- | --- | --- |
| Once | 0.07 | 0.02 |
| 3 times, 1 minute apart | 0.46 | 0.14 |
| 3 times, 1 day apart | 0.46 | 0.21 |

Spaced practice holds up better at a week, as the paper's data did.

## Spacing rules under each sourced truth

Run on code at b85f913 with `--world evidence --end-on-win`, the same course,
16 students per cell and the same seeds as
[run 002](../evidence/simulator-run-002.md). The course and its papers stay
local; the [full report](176-forgetting-truth/report-main.md) has every cell.
The matched student is unchanged, so its row is a check: it reproduces run
002 (22.4 marks at 21 days).

Mean exam marks out of 100 (random / FSRS due-only / old greedy / full rule v1):

| Student | 3 days | 21 days | 90 days |
| --- | --- | --- | --- |
| matched (unchanged) | 1.5 / 1.6 / 1.4 / **6.2** | 2.9 / 3.3 / 1.7 / **22.4** | 7.4 / 4.0 / 1.5 / **28.5** |
| fast forgetter, rate 1.79 (was 2) | 0.2 / 3.0 / 0.5 / **9.8** | 3.5 / 4.3 / 1.1 / **26.6** | 7.4 / 5.0 / 0.9 / **34.4** |
| slow forgetter, rate 0.27 (was 0.5) | 1.3 / 1.0 / 0.6 / **6.3** | 2.1 / 4.2 / 1.0 / **25.9** | 10.5 / 4.5 / 0.9 / **32.0** |
| activation memory (was power law) | 0.1 / 0.1 / 0.0 / **2.2** | 0.3 / 1.1 / 0.5 / **9.2** | 0.4 / 1.8 / 0.4 / **19.5** |

Run 002, full rule, for comparison: fast 9.6 / 25.4 / 33.9, slow 6.4 / 22.9 /
31.2, power law 8.2 / 27.5 / 41.6.

What holds:

- The full rule (ADR-0051) beats random, FSRS due-only and old greedy in
  **all 12 cells** for each comparison, with 95% intervals above zero
  (smallest gain 2.1 marks, activation memory at 3 days).
- The new FSRS rates change little. They are close to run 001's guesses, so
  the fast and slow forgetters move by 1 to 3 marks.

What changes:

- The activation-memory student is much harder to teach. The full rule
  falls from 27.5 to 9.2 marks at 21 days and from 41.6 to 19.5 at 90 days;
  the other rules fall to about 0 to 2. One trace keeps only about 7% recall
  a day later, against 90% or more for an FSRS student, so the selector, which predicts
  with FSRS, overrates what the student keeps. This is the world where its
  forgetting assumption is most wrong, and the rule still wins.
- As in run 002, the full rule scores a little higher for the fast forgetter
  than for the matched student. Not investigated here.

Spacing rules compared here are the four selection rules in the grid. A
sweep over the selector's own FSRS settings under the activation memory is
not run.

## What this does not settle

- No published data measures forgetting of exam-style problem solving at
  this grain. A course study that logs retests would replace both sources.
- The FSRS rates sit on our default weights. The 10th and 90th percentile
  users (rates 4.45 and 0.092) and users whose other weights differ are not
  run here.
