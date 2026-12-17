# ADR-0133: Offer voluntary practice on saved course material

- **Status:** Proposed for local playtesting in [#630](https://github.com/Mosaic-Labs-Dev/vanilla/issues/630)
- **Date:** 2026-12-16
- **Deciders:** Pending human review
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [A9, A11, A12, A33, B1, C4, C13 and C69](../parameters.md)

## Context

[The first study cycle](https://github.com/Mosaic-Labs-Dev/vanilla/issues/77) needs evidence that answers affect later questions. The [exam selector](../../packages/core/src/selector/stored-items.ts) requires a mark weight and a reference difficulty for each item. Neither can be inferred from a saved lecture alone. The [self-check](../../packages/core/src/map/course-examples.ts) runs locally without either value.

## Decision proposed

Keep self-check as the default. After explicit opt-in, use the learner's model to draft a short question and private rubric from a sourced course item. Store its provisional C4 estimate separately. Refuse a missing estimate. Send the typed answer to the configured marker on submission. Keep the personal note and introduction private.

For this drill only, give each eligible item a turn before beginning another pass. Among equally visited items prefer the lower estimated ability, retaining course order on a tie. Replay completed turns in presentation order with the [existing ability update](0071-ability-update-moment-matching.md), starting at the [existing prior](0057-cold-start-average-wide-uncertainty.md). Store confidence as observed. No confidence multiplier, exam date, learning gain, memory grade or mastery threshold follows from a mark. The next question requires another explicit action.

A practice question belongs to one learner and one course snapshot. [Migration 0013](../../packages/core/migrations/0013_practice.sql) links its open session, question, rubric and optional answer. A turn opens a session on publication and closes it with the mark. A replayed submission with the same token and answer returns the first persisted result. A different answer against a completed turn is rejected. A fresh presentation has a fresh identity even if the wording repeats.

## Alternatives and evidence

- Keep only ungraded review. This works offline and avoids inference charges, but supplies no assessed evidence.
- Wait for [#61](https://github.com/Mosaic-Labs-Dev/vanilla/issues/61) and [#165](https://github.com/Mosaic-Labs-Dev/vanilla/issues/165) before offering any marked question. This leaves the local learner flow untested while the exam policy and durable model are under review.
- The [paired geometry test](../../packages/web/test/practice.test.ts) changes a first mark, keeps the second fixed and reopens SQLite before the next pass. The selected topic changes. This checks implementation sensitivity only. The [difficulty study](https://github.com/Mosaic-Labs-Dev/vanilla/blob/649670d/docs/research/246-difficulty-history.md) illustrates why an apparent improvement can disappear on later responses.

## Consequences

This ordering is an unverified product judgement for a voluntary drill. It can favour noisy low estimates, repeat content and miss prerequisite structure. It supplies no evidence of exam gain. Keep the [simulation requirement](0055-simulate-before-shipping-selection-rules.md) for exam selection. Review [#630](https://github.com/Mosaic-Labs-Dev/vanilla/issues/630) before wider release. To withdraw marked practice, remove the web entry's practice database dependency. Keep the free path and all stored records and migration receipts.
