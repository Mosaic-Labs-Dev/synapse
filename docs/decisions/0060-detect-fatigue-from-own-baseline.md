# ADR-0060: A per-student focus model that detects fatigue and paces sessions with breaks

- **Status:** Accepted as the first version, pending validation in the simulator ([ADR-0055](0055-simulate-before-shipping-selection-rules.md))
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [B5](../parameters.md#b5) (changed), [C15](../parameters.md#c15) (changed), new rows [B14](../parameters.md#b14), [B15](../parameters.md#b15), [B16](../parameters.md#b16), [C50](../parameters.md#c50), [C51](../parameters.md#c51), [C52](../parameters.md#c52)

## Context

Sessions end when fatigue sets in, judged from the student's own drop in accuracy and speed ([ADR-0005](0005-engagement-return-not-length.md)), and the stop rule uses fatigue ([ADR-0054](0054-worth-of-a-minute-and-stop-rule.md)). Detecting fatigue is not enough. Focus falls with time on task and comes back with rest, so a session can be paced and broken up to get more learning from the same time. We don't ask students how tired they are ([ADR-0014](0014-confidence-signals.md)), and we learn only from each student's own data ([ADR-0006](0006-per-student-data-only.md)).

## Decision

### 1. A focus state, fitted per student

Each student has a hidden **focus level F** between 0 and 1, which starts each session near 1.

- **While working, F falls** with minutes on task, with time constant τ_work ([B14](../parameters.md#b14)). Harder questions may drain it faster, which is **unverified**.
- **During a break, F recovers** towards 1, with time constant τ_rest ([B15](../parameters.md#b15)).
- **Low focus lowers both performance and learning ([B16](../parameters.md#b16)).** The predicted chance of a correct answer drops, and the learning gain from a question (δ, [B9](../parameters.md#b9)) shrinks. Answers given while switched off barely predict later learning (Chen et al., 2021).
- **F is updated after every answer** from what the model expected against what happened:
  - Accuracy below prediction over a short window ([C51](../parameters.md#c51)).
  - Slowing against the predicted time ([ADR-0058](0058-expected-time-per-question.md)).
  - Disengaged answers: log response time far from the student's own baseline (|z| > 3) together with low recent accuracy ([C50](../parameters.md#c50)). These answers barely update ability and don't update speed ([B10](../parameters.md#b10)).
- **τ_work, τ_rest and the size of the focus effect are fitted from the student's own sessions**: from where their accuracy starts to drift, and how much it recovers after breaks. Until then they are guesses.

F is a description of drift that we can fit, not a claim about how attention works. Researchers disagree on whether the decline comes from a depleted resource or from attention drifting off the goal (see Sources).

### 2. Pacing: breaks are an action the planner can choose

- With focus in the model, the question score ([ADR-0051](0051-score-by-change-in-exam-day-marks.md)) falls as F falls. The planner compares two options:
  - keep going at the current focus;
  - take a break of b minutes, then continue at restored focus.
  It suggests a break when the second gives more expected marks for the time, counting the break minutes.
- **Until the model is fitted, breaks follow a fixed default pattern ([C52](../parameters.md#c52))**, close to the 24-minute-work, 6-minute-break pattern that beat self-chosen breaks in one student study.
- **When focus is low, the score may favour shorter or lighter questions** if their marks per minute are higher at that focus level. This falls out of the score, with no separate rule. Whether lighter formats actually help tired students is **unverified**.
- Switching topic (interleaving) may also hold focus, since brief switches of goal prevented the decline in one vigilance study. This is a hypothesis to test in the simulator, not a rule.
- A suggested break or stop is shown after a likely win ([ADR-0005](0005-engagement-return-not-length.md)). The student can carry on.

## Alternatives considered

- **Detect fatigue and stop, with no model:** can't plan breaks or compare "rest now" against "push on".
- **Fixed Pomodoro timer for everyone:** a reasonable default, kept until fitting, but students differ in how long they focus.
- **Let students choose their own breaks:** in one study this led to more fatigue and less concentration than set breaks, with the same work done.
- **Ask the student how tired they are:** we've decided against self-report questions ([ADR-0014](0014-confidence-signals.md)).
- **A resource that depletes across the whole day:** a large naturalistic study found only about a 1% dip across the day, against 4–5% within a session. Time within a session matters more.

## Consequences

- The simulator ([ADR-0055](0055-simulate-before-shipping-selection-rules.md)) needs a student whose focus falls and recovers, to test pacing rules and check that breaks earn their minutes.
- Fitting needs several sessions per student. Early sessions run on the default pattern.
- If the student model is wrong, a run of misses can look like low focus. Requiring accuracy to agree with speed or disengagement signals reduces false alarms. How well this works is **unverified**.
- Break benefits are smaller for demanding thinking tasks than for routine ones in the evidence so far. The model must earn its breaks from this student's data, not assume them.

## Sources

- Chen, Fang, Shi, Sabatini, Greenberg, Frijters & Graesser (2021). Automated disengagement tracking within an intelligent tutoring system. *Frontiers in Artificial Intelligence*, 3, 595627. https://doi.org/10.3389/frai.2020.595627 (baseline from each student's own early correct answers. Answers with |z| > 3 on log response time and low local accuracy were flagged; they were 18.5% correct against 71.8%. Only accuracy on engaged answers predicted learning gains.)
- Lindner, Lüdtke & Nagy (2019). The onset of rapid-guessing behavior over the course of testing time. *Frontiers in Psychology*, 10, 1533. https://doi.org/10.3389/fpsyg.2019.01533 (rapid guessing rose with time on test, with onset differing between students)
- Randles, Harlow & Inzlicht (2017). A pre-registered naturalistic observation of within domain mental fatigue and domain-general depletion of self-control. *PLoS ONE*, 12(9), e0182980. https://doi.org/10.1371/journal.pone.0182980 (accuracy fell after about 28 minutes on task, 4–5% below peak by about 50 minutes, but only about 1% across the time of day. Cognitive-training data, not study.)
- Albulescu, Macsinga, Rusu, Sulea, Bodnaru & Tulbure (2022). "Give me a break!" A systematic review and meta-analysis on the efficacy of micro-breaks for increasing well-being and performance. *PLoS ONE*, 17(8), e0272460. https://doi.org/10.1371/journal.pone.0272460 (breaks of 10 minutes or less raised vigour, d = 0.36, and reduced fatigue, d = 0.35. Overall performance gain was not significant, d = 0.16, and absent for cognitively demanding tasks, d = −0.09. Longer breaks gave larger performance boosts.)
- Biwer, Wiradhany, oude Egbrink & de Bruin (2023). Understanding effort regulation: comparing "Pomodoro" breaks and self-regulated breaks. *British Journal of Educational Psychology*, 93(S2), 353–367. https://doi.org/10.1111/bjep.12593 (students with set breaks reported less fatigue and more concentration than those choosing their own, and finished the same work in less time)
- Ariga & Lleras (2011). Brief and rare mental "breaks" keep you focused: deactivation and reactivation of task goals preempt vigilance decrements. *Cognition*, 118(3), 439–443. https://experts.illinois.edu/en/publications/brief-and-rare-mental-breaks-keep-you-focused-deactivation-and-re/ (occasional brief switches of task goal prevented the usual decline in a vigilance task)
- Thomson, Besner & Smilek (2015). A resource-control account of sustained attention: evidence from mind-wandering and vigilance paradigms. *Perspectives on Psychological Science*, 10(1), 82–96. https://doi.org/10.1177/1745691614556681 (an account in which control over attention, not the resource itself, wanes with time). Volume and pages **unverified**.
- The shape of the focus model (exponential fall and recovery), its starting values, the effect of difficulty on drain, and lighter formats at low focus: team judgement, no source.
