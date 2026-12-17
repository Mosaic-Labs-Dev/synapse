# When do students end a study session early?

[Issue #376](https://github.com/Mosaic-Labs-Dev/vanilla/issues/376) asks for a quit model for the simulator. [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md) promises "a simple fatigue and quit model", but a simulated session ends only when the day's minutes run out, when the student follows the [ADR-0054](../decisions/0054-worth-of-a-minute-and-stop-rule.md) stop suggestion, or on a skipped day.

**No data found measures quitting before a planned time.** The logs below record when sessions end, not why or what the student planned. They give an upper bound on how often a session ends after an answer, and which signals go with an ending. Use them as a swept range for the simulator ([C89](../parameters.md#c89)), with no early quitting as one end, until the app can learn each student's pattern from their own sessions.

## Evidence

| Source | Data | Session end defined as | What it shows | Strength for this question |
|---|---|---|---|---|
| Lee et al., [Deep Attentive Study Session Dropout Prediction in Mobile Learning Environment](https://arxiv.org/abs/2002.11624) (Riiid, arXiv 2020) | Santa (TOEIC app): 13,840,169 interactions, 216,575 users, 772,235 sessions | 1 hour without activity | 17.92 questions and 26.00 minutes per session on average, so 1/17.92 = 5.58% of responses end a session. Elapsed time, position in session and earlier dropouts improve prediction (AUC 0.688 to 0.766); endings relate more to the latest interactions than earlier ones | Moderate: large, self-paced, but every session ending counts, planned or not |
| Hansen, Hansen, Alstrup & Lioma, [Modelling End-of-Session Actions in Educational Systems](https://arxiv.org/abs/1909.06856) (arXiv 2019) | Edulab (Danish school maths): 71,341,770 actions, 2,587,876 sessions, 85,780 students | 15 minutes without activity | About 3.6% of actions end a session (sessions ÷ actions, our calculation). Lengths spike at multiples of 5, consistent with set assignments. About half the sessions are homework only. Ending probability is highest at the very start of a session | Weak for self-paced study: much of it is assigned work |
| Botelho, Varatharaj, Van Inwegen & Heffernan, [Refusing to Try: Characterizing Early Stopout on Student Assignments](https://par.nsf.gov/biblio/10095358-refusing-try-characterizing-early-stopout-student-assignments) (LAK 2019) | ASSISTments skill builders, 2016–17; 3,641 students who stopped out | Leaving an unfinished assignment and never returning | Stopping on the first problem was about twice the expected count (3,076 observed vs 1,371 expected), often after opening a problem with no attempt. No overall rate is given. Correlational | Moderate on *when*: early endings, not after runs of errors |
| Karumbaiah, Baker & Shute, [Predicting Quitting in Students Playing a Learning Game](https://files.eric.ed.gov/fulltext/ED593115.pdf) (EDM 2018) | Physics Playground, 137 students in grades 8–9, 34 levels | Leaving a level without solving it | Quit rates differ by level from 4.32% to 73.76%. Past quits predict quitting; fewer restarts go with less quitting | Weak: a game level, not a study session |
| Lomas, Patel, Forlizzi & Koedinger, [Optimizing Challenge in an Educational Game Using Large-Scale Design Experiments](https://doi.org/10.1145/2470654.2470668) (CHI 2013) | Battleship Numberline, 10,478 and 69,642 anonymous play sessions, randomised difficulty | Voluntary play time | "The easier the game, the longer people played", with no inverted U (quadratic term p = 0.8). Easier targets slowed learning | Moderate for direction: harder work shortens voluntary sessions; no per-answer hazard |

Not found: a per-answer effect size for "a wrong answer raises the chance of ending the session" in self-paced practice. The Edulab paper lists correctness as a model feature but reports no effect for it; the Santa paper reports no correctness effect either.

## What the simulator can use

- **Shape.** An end-of-session chance after each answer, which rises with elapsed time, is high near the start (early stopout), and may rise after wrong answers or harder items. The size of the error and difficulty terms is unknown.
- **Range for the per-answer chance.** From 0 (today's simulator: nobody quits early) to about 5.6% (Santa, where every session end counts, including planned ones). Edulab's 3.6% sits inside it. Both are upper bounds on *early* quitting, because they include sessions that ended as planned.
- **Error and difficulty terms.** No value. Sweep them with the hazard, from no effect upward, and report rules that win only when quitting ignores difficulty. The direction is supported by Lomas et al.; the size is not.

## Registered value

[C89](../parameters.md#c89): the simulator's early-quit model. TBD, swept between 0 and 5.6% per answer, **unverified**. It is not implemented in this change; a follow-up adds the hazard to `packages/sim` so the [ADR-0054](../decisions/0054-worth-of-a-minute-and-stop-rule.md) stop rule, [ADR-0005](../decisions/0005-engagement-return-not-length.md)'s end on a win, and rules that front-load hard items can be compared with quitting on.

## How it could be learned instead

Per student, from their own session logs: the app sees when each session ends, after which answer, and how long it ran. A planned length (a daily target the student sets) would separate early quitting from planned endings, which no source above can do.

## Related values

The issue's red team noted `minutesPerDay` and `skipChance` in `packages/sim/src/students.ts` share this session model. They are out of scope here.
