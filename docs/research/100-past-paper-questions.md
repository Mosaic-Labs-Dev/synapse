# Past papers in question generation: what is safe to build now

[#100](https://github.com/Mosaic-Labs-Dev/vanilla/issues/100) · [#158](https://github.com/Mosaic-Labs-Dev/vanilla/issues/158) · [ADR-0044](../decisions/0044-reserve-past-papers-use-isomorphs.md) (Proposed) · [ADR-0027](../decisions/0027-generate-questions-from-chosen-items.md) · [ADR-0039](../decisions/0039-per-item-marking.md) · [ADR-0080](../decisions/0080-question-spec.md)

This note checks whether the existing evidence is enough to wire isomorphs and style examples into practice generation. It adds no new value and no new external source.

## What the existing notes settle

- **Wording overlap (C31).** [The C31 note](400-isomorph-wording-overlap.md) gives a deterministic measure, source-token coverage, and one rule that needs no number: reject full coverage. It found **no validated cut-off** for partial coverage and recommends withholding variants of reserved parts while protection is unverified. The measure is built as `sourceCoverage` and `checkWordingOverlap` in `packages/core/src/questions/wording-overlap.ts`. The bound is `C31` in `tunables.yaml`, unset.
- **Difficulty (C32).** [The C32 note](401-isomorph-difficulty.md) proposes comparing solution demands and response format, with no numerical tolerance, and giving the variant its own C4 estimate. No automatic method is validated. Practice therefore takes the difficulty check and the estimate as hooks (`IsomorphHooks`) that nothing supplies yet.
- **Tag check (ADR-0027).** The embedding check after generation is not built. It is a hook too.

## What is built, and what stays off

| Route | Needs | State now |
|---|---|---|
| Isomorph of a past-paper part | A part with exactly the target's primary items, kept wording and an unguessed tag; C31 set; tag, difficulty and estimate hooks | Off: C31 unset and no hooks. No model call is made |
| Style examples | C107 and C115 set; at least one eligible part | Off: both unset ([#825](https://github.com/Mosaic-Labs-Dev/vanilla/issues/825)). No examples are sent |
| Plain generator | Nothing new | Used, as before |

A route whose value or check is missing is skipped before any model call, so the student's key is not spent on a question that could never be served. When a route runs and its question fails a check, the question is dropped and the plain generator runs.

Both routes take parts only from papers the student allowed for direct practice. Papers saved for timed conditions, and papers with no choice yet, are never sources of isomorphs or style examples. This is stricter than ADR-0044, which intends isomorphs of reserved parts. It follows the C31 note's advice to withhold variants of reserved parts until protection is verified. Lifting it needs the C31 bound, the sibling-part comparison the note asks for (every reserved part, not only the source) and the shared stem in the compared text: the stored `fullText` holds the part's own wording without its question's shared setup (see the [geometry fixture](400-isomorph-wording-overlap.md#geometry-fixture)).

The paper's choice is read again after generation, so a paper switched to timed conditions during a model call is not used.

## Chat study

In chat ([ADR-0143](../decisions/0143-chat-study-one-call-per-question.md)) the host model writes the question from the brief and shows it before Vanilla sees it. A wording check can't run before display there, so chat briefs carry no style examples or isomorph sources. This is a judgement call, easy to reverse once a check can run on the host's draft ([decision review #829](https://github.com/Mosaic-Labs-Dev/vanilla/issues/829)).

## Comparison with and without examples

`packages/core/test/practice-past-papers.test.ts` runs practice on the geometry fixture course with a fake model, with and without style examples (test values for C107 and C115 only). It checks what is sent, that the served question's coverage of its example is below the bound, and that a draft restating the example is dropped. A fake model can't show whether examples improve questions. That comparison needs a real model and is part of [#825](https://github.com/Mosaic-Labs-Dev/vanilla/issues/825).
