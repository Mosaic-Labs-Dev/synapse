# ADR-0046: Without an exam date, find a rough one, or maximise average recall over a rolling window

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [B7](../parameters.md#b7), [C44](../parameters.md#c44)

## Context

The exam date is optional ([ADR-0045](0045-exam-date-optional.md)), but the objective ([ADR-0003](0003-objective-exam-marks-per-minute.md)) needs to know when the student will need what they learn. An earlier version of this record proposed keeping every item at a fixed target recall (90%, as Anki does). That target ignores marks and minutes, so an undated course could not be scored on the same scale as a dated one.

## Decision

1. **Look for a rough date first.** The syllabus or course page often gives the exam period, and "roughly which month is the exam?" is one tap. A rough date is treated as a short window around that month, and the course is then scored like a dated one.
2. **With no date at all, maximise average recall over a rolling window** of the next H days ([C44](../parameters.md#c44), 90 days):

   P(no date) = (1/H) × ∫ from 0 to H of A × R(t) dt

   where A is the ability chance and R(t) the FSRS recall t days ahead. This is the expected exam-day chance if the exam could fall on any day in the window with equal probability. The window rolls forward each day.
3. **There is no fixed target retention** in this mode ([B7](../parameters.md#b7)). The retention level falls out of the window objective, which uses marks and minutes like everything else.
4. **When a date is added,** the objective re-targets to marks on that day and the calendar re-plans.
5. The window length is a guess. The simulator ([ADR-0055](https://github.com/Mosaic-Labs-Dev/synapse/pull/20), proposed) compares 30, 90 and 365 days.

## Alternatives considered

- **Fixed target retention, such as 90% (the earlier proposal):** what Anki users run, and it works for them. But it ignores marks and minutes, so it can't be compared with dated exams in one score.
- **Discounting (the near future counts more):** gives almost the same numbers as a window, and has no learning evidence that it is better.
- **Minimise the cost of reaching a target stability (SSP-MMC, Ye et al., 2022):** deployed at scale, but needs a target stability, which is another guessed horizon.
- **Assume a default date, such as the end of term:** a made-up deadline distorts the plan more than a spread of dates does.

## Consequences

- Dated and undated courses share one score, so a student can have both.
- The calendar needs the integral (or a few sample days) instead of one date. Cheap.
- Under the FSRS defaults, the gain from one review changes by under 10% across windows from 7 to 365 days ([explainer, section 10](https://claude.ai/artifact/QEZnQfisf4c2ec6R5LSg6S)), so the exact length matters little for choosing reviews. It matters more for new material versus review, and for how far apart reviews are spaced. That is what the simulator must check.

## Sources

- Tabibian, B. et al. (2019). Enhancing human learning via spaced repetition optimization (MEMORIZE). *PNAS* 116(10). https://doi.org/10.1073/pnas.1815156116 (optimises recall summed over a time window, minus a cost on reviews)
- FSRS wiki, "The optimal retention": FSRS picks the retention that minimises study time per unit of total knowledge (the sum of recall chances), the same kind of objective. https://github.com/open-spaced-repetition/fsrs4anki/wiki/The-optimal-retention
- Cepeda, N. J. et al. (2008). Spacing effects in learning: a temporal ridgeline of optimal retention. *Psychological Science* 19(11). https://doi.org/10.1111/j.1467-9280.2008.02209.x (gaps too long cost much less than gaps too short, so when the date is unknown a long window is the safer mistake)
- Ye, J., Su, J. & Cao, Y. (2022). A stochastic shortest path algorithm for optimizing spaced repetition scheduling. *KDD '22*. https://doi.org/10.1145/3534678.3539081
- FSRS `desired_retention`, default 0.9: [py-fsrs v6.3.4](https://github.com/open-spaced-repetition/py-fsrs/blob/v6.3.4/fsrs/scheduler.py)
- Asking for a rough date first, and the 90-day window: team judgement, no source. No study compares window lengths.
