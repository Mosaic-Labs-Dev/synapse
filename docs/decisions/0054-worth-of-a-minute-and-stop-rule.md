# ADR-0054: A daily study budget; the calendar sets the worth of a minute; sessions stop when questions fall below it

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [A7](../parameters.md#a7), [B5](../parameters.md#b5), [C15](../parameters.md#c15), new rows [C48](../parameters.md#c48), [C49](../parameters.md#c49)

## Context

The objective is per minute ([ADR-0003](0003-objective-exam-marks-per-minute.md)), and the calendar plans sessions up to the exam ([ADR-0008](0008-architecture-map-loop-calendar.md)). The per-question score in [ADR-0051](0051-score-by-change-in-exam-day-marks.md) says which question is best, but not whether any question is worth asking right now. With months to go, a minute today is cheap. With two days to go, it is precious. Sessions already end on a win and at fatigue ([ADR-0005](0005-engagement-return-not-length.md)), but there is no value-based reason to stop.

## Decision (proposed)

- **The student sets a daily study budget in minutes.** They can set a different amount for particular days. If they set none, a default is used ([C48](../parameters.md#c48)) and they are told so.
- **The planner spreads reviews and new material within that budget.** Each night the calendar re-plans each day up to the exam, from the budget and what actually happened that day (as in [ADR-0008](0008-architecture-map-loop-calendar.md)). It never plans more than the budget.
- **The planner warns when the budget can't cover the course by the exam ([C49](../parameters.md#c49)).** It compares the minutes the plan needs with the minutes the budget gives up to the exam date. If the budget falls short, it tells the student how many extra minutes a day would cover the course, and which items will be left thin if they keep the current budget. The plan still runs within the budget: the highest-value items come first, because the score already ranks them.
- **Each day gets a "worth of a minute" ([A7](../parameters.md#a7))**: the score of the last question that fits within that day's planned minutes. It rises as the exam nears and minutes get scarce.
- **A session suggests stopping when the first of these happens:**
  1. the best available score falls below the day's worth of a minute;
  2. fatigue shows in the student's own accuracy and speed ([B5](../parameters.md#b5));
  3. the planned length is reached ([C15](../parameters.md#c15)).
  The last question is chosen to be a likely win ([ADR-0005](0005-engagement-return-not-length.md)). A student who wants to keep going can.

## Alternatives considered

- **No budget; the planner asks for whatever it needs:** students can't plan their week around that, and it ignores their real limits.
- **Fixed session length only:** ignores whether more questions are worth anything today.
- **Stop only on fatigue:** keeps asking low-value questions when the student is fresh, which uses up goodwill needed for coming back.
- **Use the ratio score with no threshold:** always finds a "best" question, even when the best one is worth almost nothing.

## Consequences

- One number per day ties the calendar to the session. A re-plan that frees time lowers the bar, and a missed session raises it.
- Needs the student's daily budget. Planning is only as good as that number, and students may skip sessions they planned. Re-planning each night absorbs missed days, and a missed day can trigger the warning.
- The warning needs an estimate of the minutes the course needs, which depends on time per question ([ADR-0058](0058-expected-time-per-question.md)) and how many reviews each item needs before the exam. Early on, both are rough.

## Sources

- The daily budget, the default when none is given and the rule for when the warning appears: team judgement, no source.

- Treating the worth of a minute as the value of the marginal question within a time budget is the standard Lagrangian view of a budget constraint. Applying it here is team judgement, no source.
- Cepeda, Vul, Rohrer, Wixted & Pashler (2008). Spacing effects in learning: a temporal ridgeline of optimal retention. *Psychological Science*, 19(11), 1095–1102. https://doi.org/10.1111/j.1467-9280.2008.02209.x (best review gaps shrink as the test nears, which is why the plan must change day by day)
