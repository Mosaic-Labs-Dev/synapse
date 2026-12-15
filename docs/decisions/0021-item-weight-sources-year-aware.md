# ADR-0021: Item weights come from ranked sources and are year-aware

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** in part, [ADR-0059](0059-topic-weights-bayesian-update.md) (recency decay and the trend signal)
- **Parameters:** [C3](../parameters.md#c3), [C10](../parameters.md#c10), [C11](../parameters.md#c11), [C18](../parameters.md#c18), [C23](../parameters.md#c23)

## Context

The objective ([ADR-0003](0003-objective-exam-marks-per-minute.md)) needs a mark weight for each item. Past papers are the best evidence, but not every student has them, and old papers may cover topics no longer on the syllabus.

## Decision

**Sources, strongest first** ([C18](../parameters.md#c18)):
1. Past papers
2. Practice or supervision questions
3. The syllabus
4. Lecture emphasis (what is covered more is more likely to come up)

All available sources are combined. Without past papers, weight comes from the remaining sources ([C3](../parameters.md#c3)).

**Year-aware:**
- Record each past paper's **year** at upload. The model reads it from the paper, and asks the student if it can't.
- **Recent papers count more** ([C11](../parameters.md#c11)).
- Topics **not on the current syllabus are excluded**, however often they came up in old papers.
- Topics added to the syllabus recently have little past-paper history, so they lean on lectures and the syllabus.
- A topic appearing less and less often over the years is a signal too ([C23](../parameters.md#c23)).

The exact formula is [ADR-0022](0022-item-weight-formula.md) (Proposed).

## Alternatives considered

- **Equal weights without past papers:** ignores real signal in what the course emphasises.
- **Treat all past papers equally:** over-weights topics that are no longer examined.

## Consequences

- We need the paper year, and ideally the syllabus. A missing syllabus is handled by [ADR-0023](0023-find-missing-syllabus-online.md).

## Sources

- Team judgement, no source.
