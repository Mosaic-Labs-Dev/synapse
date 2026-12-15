# ADR-0054: Study as long as you can; plan from expected study time; suggest stopping when questions fall below the worth of a minute

- **Status:** Accepted as the first version, pending validation in the simulator ([ADR-0055](0055-simulate-before-shipping-selection-rules.md))
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [A7](../parameters.md#a7), [B5](../parameters.md#b5), [C15](../parameters.md#c15), new rows [B13](../parameters.md#b13), [B21](../parameters.md#b21), [C60](../parameters.md#c60)

## Context

The objective is per minute ([ADR-0003](0003-objective-exam-marks-per-minute.md)), and the calendar plans sessions up to the exam ([ADR-0008](0008-architecture-map-loop-calendar.md)). The per-question score in [ADR-0051](0051-score-by-change-in-exam-day-marks.md) says which question is best, but not whether any question is worth asking right now. With months to go, a minute today is cheap. With two days to go, it is precious. Sessions already end on a win and at fatigue ([ADR-0005](0005-engagement-return-not-length.md)), but there is no value-based reason to stop.

## Decision

- **No study budget.** The student sits down and studies for as long as they can. Each question is the best next one by the score ([ADR-0051](0051-score-by-change-in-exam-day-marks.md)), whether that is a review or new material. The student never has to plan their time.
- **The planner uses an estimate of future study time ([B13](../parameters.md#b13)).** It is learnt from the student's own past sessions: how many minutes they tend to study on each day of the week, including days they skip. Until there are enough sessions, it is a guess. It is used only for planning: spacing reviews across the days ahead, and setting the worth of a minute below. Each night the plan is redone from what actually happened (as in [ADR-0008](0008-architecture-map-loop-calendar.md)).
- **The estimate rises as the exam nears ([B21](../parameters.md#b21)).** Students study more as a test approaches. Expected minutes on a future day = the student's usual minutes for that weekday (B13) × a ramp that grows as days to the exam fall: 1 + a × exp(−days to exam ÷ τ).
  - Until fitted, a and τ follow a default shape ([C60](../parameters.md#c60)), a guess.
  - The ramp is fitted per student from their own sessions against days to the exam, kept close to the default until there is data from the run-up to an exam (including earlier exams, if any).
  - This is a forecast of what the student will do, used to place reviews. It is not a target, and it is never shown as one.
- **No coverage or marks predictions are shown to the student.** The tool paces the work; how much to study is the student's choice. It does not warn that their time won't cover the course or forecast their marks.
- **Each day gets a "worth of a minute" ([A7](../parameters.md#a7))**: the score of the last question that fits within the study time expected before the exam. It rises as the exam nears and minutes get scarce.
- **A session suggests stopping when the first of these happens:**
  1. the best available score falls below the day's worth of a minute;
  2. fatigue shows in the student's own accuracy and speed ([B5](../parameters.md#b5));
  3. the focus model says a break or ending gives more than carrying on ([ADR-0060](0060-detect-fatigue-from-own-baseline.md)).
  These are suggestions, not limits. Reason 1 usually means more questions today add little, because reviews work better spread out, so the app suggests coming back later. The last question is chosen to be a likely win ([ADR-0005](0005-engagement-return-not-length.md)). A student who wants to keep going can.

## Alternatives considered

- **Warn the student when their study time looks too short to cover the course:** rejected. Synapse is a tool that paces the work, not a judge of how much the student should study.
- **A daily study budget set by the student:** the time a student has changes day to day, and a budget makes them plan. The scorer already picks the best next question for however long they study, so a budget adds work and no value.
- **Fixed session length only:** ignores whether more questions are worth anything today.
- **Stop only on fatigue:** keeps asking low-value questions when the student is fresh, which uses up goodwill needed for coming back.
- **Use the ratio score with no threshold:** always finds a "best" question, even when the best one is worth almost nothing.

## Consequences

- One number per day ties the calendar to the session. Studying more than expected lowers the bar, and a missed day raises it.
- Planning is only as good as the estimate of future study time. Early on it is a guess. Re-planning each night absorbs surprises.
- The pacing mainly sets the review calendar: where spaced reviews fall across the days ahead, and how many fit.
- Expecting more time near the exam lets the plan place more reviews late, but it must not push first learning late. Students who left most of their work to the last week scored lower in one study (Hsu et al. 2023). The score already favours earlier study, since spacing needs time ([ADR-0051](0051-score-by-change-in-exam-day-marks.md)). The simulator ([ADR-0055](0055-simulate-before-shipping-selection-rules.md)) should check that the ramp does not lead the plan to defer new items.

## Sources

- The starting estimate of study time and the default ramp shape: team judgement, no source.
- Mawhinney, Bostow, Laws, Blumenfeld & Hopkins (1971). A comparison of students' studying-behavior produced by daily, weekly, and three-week testing schedules. *Journal of Applied Behavior Analysis*, 4(4), 257–264. https://doi.org/10.1901/jaba.1971.4-257 (with weekly or three-weekly tests, study time rose as each test approached; author list and pages **unverified**)
- Hsu, Horikoshi, Li, Majumdar & Ogata (2023). Supporting "time awareness" in self-regulated learning: how do students allocate time during exam preparation? *Smart Learning Environments*, 10, 21. https://doi.org/10.1186/s40561-023-00243-z (log data from 116 students over the 34 days before an exam; students who did most of their review in the final week scored lower)
- Treating the worth of a minute as the value of the marginal question within a time budget is the standard Lagrangian view of a budget constraint. Applying it here is team judgement, no source.
- Cepeda, Vul, Rohrer, Wixted & Pashler (2008). Spacing effects in learning: a temporal ridgeline of optimal retention. *Psychological Science*, 19(11), 1095–1102. https://doi.org/10.1111/j.1467-9280.2008.02209.x (best review gaps shrink as the test nears, which is why the plan must change day by day)
