# ADR-0117: Separate generated test evidence from awarded credit

- **Status:** proposed (pending human review) in [#503](https://github.com/Mosaic-Labs-Dev/vanilla/issues/503)
- **Date:** 2026-12-16
- **Deciders:** Pending
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [A27](../parameters.md#a27), [C81](../parameters.md#c81)

## Context

Generated tests can contain false assertions. Removing them can also let faulty programs pass. The [#442 study](../research/442-generated-tests.md) finds both effects on the same task. [ADR-0039](0039-per-item-marking.md) requires credit per item. No evidence supports a universal confidence value.

## Decision

Test the following rule offline if a course needs executable answers. Retain [ADR-0066](0066-prior-learning-gain-per-format.md) and the separate scope review in [#488](https://github.com/Mosaic-Labs-Dev/vanilla/issues/488). The benefit of this procedure is team judgement, **unverified**.

- Map each check to an explicit scheme criterion before scoring. Check generated expectations against an independently justified reference or valid-output rule. Quarantine conflicts. Investigate the specification, reference and missing coverage before awarding the affected credit.
- Apply the scheme's scoring and dependency rules to verified evidence. A repeated test earns no extra credit. For each item divide earned points by its positive maximum. Passing examples cannot establish an unobserved method or prove general correctness.
- Test confidence against independent item judgements within each generator version and setting. Use [the proposed agreement method](../research/442-generated-tests.md#confidence-and-learning). Leave the value unset. Keep [ADR-0043](0043-scale-updates-by-marking-confidence.md) and C29 separate.
- If any required evidence or confidence is missing, retain the observations for review and withhold the complete marking result and resulting learner updates. [ADR-0074](0074-marking-result.md) is proposed and the existing validator needs every part. Empty checks and operational failures supply no automatic score.

## Alternatives considered

A pass fraction counts tests instead of criterion points. A guaranteed confidence of one copies [ADR-0084](0084-choice-marking.md) beyond its proposed scope of key comparison. Formative feedback alone would spare the learner an unsupported score, though incorrect feedback can still mislead.

## Consequences

Course-specific checking and independent calibration take work. Missing judgements can bias the evidence the selector sees. Track both coverage and errors, including on new task families and retries. Keep checks local and separate under [ADR-0006](0006-per-student-data-only.md) and [ADR-0068](0068-local-and-self-hosted-only-for-now.md). No executable format, test runner or storage change follows. To withdraw, retire this ADR, its index entry, A27 and C81. Remove adoption advice and retain the measurements and existing rules.

## Sources

[Generated tests study](../research/442-generated-tests.md) with pinned CodeT data, original finite examples, classroom counterevidence and a calibration design.
