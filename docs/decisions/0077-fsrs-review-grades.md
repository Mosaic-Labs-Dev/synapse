# ADR-0077: Test binary FSRS grades for marked reviews

- **Status:** proposed (pending human review) in [#209](https://github.com/Mosaic-Labs-Dev/vanilla/issues/209)
- **Date:** 2026-12-16
- **Deciders:** Pending
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [B24](../parameters.md#b24)

## Context

Synapse marks each tested item separately ([ADR-0039](0039-per-item-marking.md)). For an item with an existing memory, FSRS needs a retrieval rating ([ADR-0010](0010-student-model-irt.md)). The reference implementation treats Hard as a success. The same partial mark could indicate missing knowledge or a slip after successful recall.

## Decision

We will test **Good for clear, unassisted recall and Again for clear failure** as a baseline for [#167](https://github.com/Mosaic-Labs-Dev/vanilla/issues/167). Only use a partial mark if the rubric separately establishes the retrieval outcome. If the mark is missing, disputed or ambiguous, the answer was assisted or a guess is flagged, keep the observation and leave the memory unchanged.

A missing duration leaves the rubric verdict intact. Keep [B4](../parameters.md#b4) unset pending [#168](https://github.com/Mosaic-Labs-Dev/vanilla/issues/168). Test a personal rapid-guess rule on later, unseen attempts following [ADR-0014](0014-confidence-signals.md) and [ADR-0006](0006-per-student-data-only.md). The first memory event remains open under [C43](../parameters.md#c43).

## Alternatives considered

- **Map all partial credit to Hard.** A failure would then follow the success branch.
- **Assign Hard and Easy from speed.** Task demands, guesses and interruptions can affect elapsed time. The transfer from flashcard self-ratings to timed exam answers is **unverified**.
- **Ask for a rating on every answer.** This conflicts with [ADR-0014](0014-confidence-signals.md).

## Consequences

The baseline can miss practice and discard information about successful recall. Compare update coverage and prediction error on identical later tests, including outcomes after skipped updates. The deferral policy is team judgement, **unverified**. This proposal changes no runtime behaviour.

## Sources

- Anki contributors (2025). [Anki Manual, Studying, answer buttons](https://github.com/ankitects/anki-manual/blob/deee69c857fd6d5f55c12939d0797ddb2a36aced/src/studying.md#L61-L77). The manual allows a binary choice.
- Open Spaced Repetition contributors (2026). [py-fsrs v6.3.4, Scheduler](https://github.com/open-spaced-repetition/py-fsrs/blob/v6.3.4/fsrs/scheduler.py#L738-L764). Rating semantics.
- [Research note for #166](../research/166-fsrs-grades.md) for the benchmark reanalysis, conflicting evidence on timing, reproducible model outputs and proposed validation.
