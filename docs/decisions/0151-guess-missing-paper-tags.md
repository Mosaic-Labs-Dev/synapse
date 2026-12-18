# ADR-0151: Guess a missing past-paper tag and ask the student to check it

- **Status:** Proposed
- **Date:** 2026-12-17
- **Deciders:** vishnu72-dev
- **Supersedes:** None. Replaces the blocking rule for paper tags proposed for ADR-0085 in [PR 513](https://github.com/Mosaic-Labs-Dev/vanilla/pull/513), which was not merged.
- **Superseded by:** None
- **Parameters:** [A6](../parameters.md#a6) (now checked by the student, not enforced at save), [C36](../parameters.md#c36) (unchanged)

## Context

Step 6 of extraction ([ADR-0050](0050-extraction-pipeline.md)) tags each past-paper part with the items it needs. Rule [A6](../parameters.md#a6) says every part tests at least one item. [#138](https://github.com/Mosaic-Labs-Dev/vanilla/issues/138) and the store check refused to save a course when any part had no primary item or any tag named an unknown item. [#437](https://github.com/Mosaic-Labs-Dev/vanilla/issues/437) reported at least one such part in every paper it looked at (unverified on current `dev`), so that rule could stop most first uploads. [#539](https://github.com/Mosaic-Labs-Dev/vanilla/issues/539) asked when incomplete tags should stop an upload and listed three options: block, block on primary tags only, or keep a draft.

## Decision

Incomplete tags never block the upload (decided by V on 2026-12-17 in #539).

1. When the tagging reply leaves a part with no known primary item, the model is asked once more, for those parts only, to pick the one item each most likely tests. A guess naming a known item becomes that part's only primary item and is marked **guessed**. A guess naming an unknown item is dropped like any other unknown tag.
2. The student checks the guesses on the upload's review screen (the shared `review.mjs`, [#121](https://github.com/Mosaic-Labs-Dev/vanilla/issues/121)). Each guessed part starts on the guessed item. The student keeps it, picks another item, or picks "No item fits". A reviewed tag is no longer marked as guessed.
3. A host with no review step (such as the chat build) saves the guesses still marked as guessed (migration 0071, `paper_parts.primary_guessed`), so a later review can find them.
4. A part with no primary item after all this is saved as a gap. It gets no share of the paper under [C36](../parameters.md#c36) and stays in `unmapped`. Unknown tags are reported and not stored.

## Alternatives

- **Block on any incomplete tag (#539 option A):** matches #138 as written, but on the #437 sample it would refuse every paper, and a retry costs another paper read.
- **Block on missing primary tags only (option B):** still refuses the paper for the most common failure.
- **Keep incomplete papers as a draft (option C):** needs a draft lifecycle, coverage rules and import checks that do not exist yet.
- **Save gaps without guessing:** never blocks, but leaves the part's marks unassigned with nothing for the student to confirm.

## Consequences

- A guessed item gets the part's share before anyone checks it. If the guess is wrong, marks go to the wrong item until the student corrects it. The review screen asks right away in the web app; the chat build has no tag review yet.
- One extra model call per paper, only when a part is left untagged.
- The store accepts parts with no primary item and checks that they match `unmapped`.

## Rollback

Revert this ADR's PR. Migration 0071 only adds a column with a default, so it can stay. Courses saved meanwhile may hold parts with no primary item or guessed tags; they read back as gaps and ordinary tags.
