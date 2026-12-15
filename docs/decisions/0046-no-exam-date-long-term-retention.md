# ADR-0046: Without an exam date, aim for steady long-term retention

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [B7](../parameters.md#b7)

## Context

The exam date is optional ([ADR-0045](0045-exam-date-optional.md)), but the objective ([ADR-0003](0003-objective-exam-marks-per-minute.md)) needs a target.

## Decision (proposed)

- **With no exam date,** the objective is **steady long-term retention**: keep every item at a steady level of recall, as spaced-repetition tools like Anki do, using a target retention ([B7](../parameters.md#b7)).
- **When an exam or goal date is added,** the objective **re-targets** to marks on that day.

## Alternatives considered

- **Assume a default date** (for example end of term): a made-up deadline would distort the plan.
- **Maximise mastery with no time dimension:** ignores forgetting.

## Consequences

- Two objective settings to test, and a smooth switch between them.
- B7 (target retention), which under a dated exam should come from the objective, becomes a real setting in this mode.

## Sources

- FSRS `desired_retention`, default 0.9: [py-fsrs v6.3.4](https://github.com/open-spaced-repetition/py-fsrs/blob/v6.3.4/fsrs/scheduler.py)
- Cepeda et al. (2006): the best spacing depends on how long material must be retained. https://doi.org/10.1037/0033-2909.132.3.354
