# ADR-0134: Guide one activity at a time

- **Status:** Proposed for local evaluation in [#638](https://github.com/Mosaic-Labs-Dev/vanilla/issues/638)
- **Date:** 2026-12-16
- **Deciders:** Pending human review
- **Supersedes:** Would replace the optional mode switch in [ADR-0133](0133-marked-practice.md)
- **Parameters:** [A1, A9, A11, A12, A33, B6, B7, B24, C4 and C13](../parameters.md)

## Context

After testing [#624](https://github.com/Mosaic-Labs-Dev/vanilla/pull/624), the owner asked for one automatically assessed path, short corrections and a way to guide what comes next. A correct answer with units failed the numeric-only demo. Showing the saved passage after a miss also repeated material that the learner did not need.

## Proposal

Keep the three-screen welcome. Before live study, disclose that the configured model receives course extracts, requests and answers and can incur charges. Never start a paid request merely by opening a page. On the first Next, recover a pending question or request one activity. Keep the introduction, voice audio and local images out of this request.

Replay the learner's completed marks with the existing IRT update. Prefer an overdue tagged card, then items with fewer visits, then weaker estimates. Keep stable map order for ties. Offer the model the preferred item, the previous topic, an alternative and an item matching words in the learner's request, omitting repeats. Use temporary indexes and passages. Exclude items whose label or passage fails the [provider input check](../../packages/core/src/activity.ts) before building the shortlist, including alternatives and redirects. A rejected item must not prevent use of eligible items. Validate the original history before filtering. See [#640](https://github.com/Mosaic-Labs-Dev/vanilla/issues/640). A request may redirect selection. It cannot change a mark or update knowledge. Discard it after use.

The [activity schema](../../packages/core/src/activity.ts) accepts five assessments and four teaching formats. Use one sourced item per turn. Require an estimated difficulty, marks and private criteria on tests. Verify choice options and compare the selected index against the private key in code. Use a short correction for the selected distractor without assigning the learner a misconception. For other tests, use the configured language marker. A drawing earns credit only for its typed or dictated description. Diagrams consist of numeric paths and labels rendered as SVG. Video uses animated paths. No provider-supplied code runs.

A lesson has no mark or learning gain. Its continuation identifies a follow-up check. Retain the current lesson in process until acknowledged. Persist questions, their original keys, response times and scores on this machine. A retry of the same submitted answer returns its saved result. Keep source records available to the system and omit citations from the learner view.

Replay FSRS-6 for explicit memorisation activities only. For this trial, map full credit to Good and zero to Again. Defer the recall rating for partial credit. Withhold every card in the current sequence of partial recalls until another assessment breaks that sequence. Keep the due dates intact. Holding only the last card allows two cards to alternate indefinitely. See [the competing-card tests](../research/641-guided-recall.md). This interaction rule is a team judgement pending review in #638. Reuse the same card on its due date with a fresh presentation token. Let the learner ask for a different activity. Each item can have one scheduled fact. Only direct replay may present its stored card. A fresh draft can test that item in another format, but cannot substitute a different memory prompt. Existing records cannot distinguish a historical substitution from an intentional change. Never use a multiple-choice mark or a lesson as a recall grade. [B24](../parameters.md#b24) is provisional. Help, guessing and recent exposure are not reliably observed. These ratings and the placeholder retention target are unsuitable as evidence of unaided recall or exam readiness.

The local trial uses the [B7 placeholder](../parameters.md#b7) to decide when a stored card can precede an unseen exercise. This diverges from the target-free objective. [Review #638](https://github.com/Mosaic-Labs-Dev/vanilla/issues/638) must resolve that discrepancy before wider release. The scheduling parameters remain unchanged.

## Alternatives and risks

Free source comparison avoids inference charges but leaves the learner to judge each answer. A fixed sequence is useful for the offline example. The proposal instead lets a model use the current course, responses and expressed preferences. The model can generate a plausible but false claim, key or figure. Structural checks cannot verify subject accuracy. The selector may miss an intended topic, and lessons can influence later performance. Keep this local trial separate from the exam selector and review generated material before wider release. See [#638](https://github.com/Mosaic-Labs-Dev/vanilla/issues/638) for the decision and alternatives.

## Withdrawal

Before integration, omit #636. Afterwards, restore the previous controller and endpoints together on a reviewed branch from dev. Keep migration 0014, its receipt, the compatible pending-choice reader and every stored answer. Disable new assessments if the reader cannot safely reopen outstanding choices. Never downgrade a live store to a free-text-only reader.
