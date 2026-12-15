# ADR-0054: Study as long as you can; plan from expected study time; suggest stopping when questions fall below the worth of a minute

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [A7](../parameters.md#a7), [B5](../parameters.md#b5), [C15](../parameters.md#c15), new rows [B13](../parameters.md#b13), [C49](../parameters.md#c49)

## Context

The objective is per minute ([ADR-0003](0003-objective-exam-marks-per-minute.md)), and the calendar plans sessions up to the exam ([ADR-0008](0008-architecture-map-loop-calendar.md)). The per-question score in [ADR-0051](0051-score-by-change-in-exam-day-marks.md) says which question is best, but not whether any question is worth asking right now. With months to go, a minute today is cheap. With two days to go, it is precious. Sessions already end on a win and at fatigue ([ADR-0005](0005-engagement-return-not-length.md)), but there is no value-based reason to stop.

## Decision (proposed)

- **No study budget.** The student sits down and studies for as long as they can. Each question is the best next one by the score ([ADR-0051](0051-score-by-change-in-exam-day-marks.md)), whether that is a review or new material. The student never has to plan their time.
- **The planner uses an estimate of future study time ([B13](../parameters.md#b13)).** It is learnt from the student's own past sessions: how many minutes they tend to study on each day of the week, including days they skip. Until there are enough sessions, it is a guess. It is used only for planning: spacing reviews across the days ahead, and setting the worth of a minute below. Each night the plan is redone from what actually happened (as in [ADR-0008](0008-architecture-map-loop-calendar.md)).
- **The planner warns when the expected study time looks too short to cover the course by the exam ([C49](../parameters.md#c49)).** It compares the minutes the plan needs with the minutes it expects the student to study before the exam date. If they fall short, it says roughly how much more time would cover the course, and which items will be left thin. It doesn't impose a budget: the highest-value items still come first.
- **Each day gets a "worth of a minute" ([A7](../parameters.md#a7))**: the score of the last question that fits within the study time expected before the exam. It rises as the exam nears and minutes get scarce.
- **A session suggests stopping when the first of these happens:**
  1. the best available score falls below the day's worth of a minute;
  2. fatigue shows in the student's own accuracy and speed ([B5](../parameters.md#b5));
  3. the session reaches the student's time-on-task limit ([C15](../parameters.md#c15), [ADR-0060](0060-detect-fatigue-from-own-baseline.md)).
  These are suggestions, not limits. Reason 1 usually means more questions today add little, because reviews work better spread out, so the app suggests coming back later. The last question is chosen to be a likely win ([ADR-0005](0005-engagement-return-not-length.md)). A student who wants to keep going can.

## Alternatives considered

- **A daily study budget set by the student:** the time a student has changes day to day, and a budget makes them plan. The scorer already picks the best next question for however long they study, so a budget adds work and no value.
- **Fixed session length only:** ignores whether more questions are worth anything today.
- **Stop only on fatigue:** keeps asking low-value questions when the student is fresh, which uses up goodwill needed for coming back.
- **Use the ratio score with no threshold:** always finds a "best" question, even when the best one is worth almost nothing.

## Consequences

- One number per day ties the calendar to the session. Studying more than expected lowers the bar, and a missed day raises it.
- Planning is only as good as the estimate of future study time. Early on it is a guess. Re-planning each night absorbs surprises, and a run of missed days can trigger the warning.
- The warning needs an estimate of the minutes the course needs, which depends on time per question ([ADR-0058](0058-expected-time-per-question.md)) and how many reviews each item needs before the exam. Early on, both are rough.

## Sources

- The starting estimate of study time and the rule for when the warning appears: team judgement, no source.
- Treating the worth of a minute as the value of the marginal question within a time budget is the standard Lagrangian view of a budget constraint. Applying it here is team judgement, no source.
- Cepeda, Vul, Rohrer, Wixted & Pashler (2008). Spacing effects in learning: a temporal ridgeline of optimal retention. *Psychological Science*, 19(11), 1095–1102. https://doi.org/10.1111/j.1467-9280.2008.02209.x (best review gaps shrink as the test nears, which is why the plan must change day by day)
