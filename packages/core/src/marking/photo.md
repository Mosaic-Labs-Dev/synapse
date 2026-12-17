# Marking a photo of handwritten working

Call `markPhoto(llm, question, photo)` from `@vanilla/core` with the student's
[model client](../../../../docs/decisions/0016-extraction-on-students-own-model.md),
a free-text [QuestionSpec](../queue/types.ts) and the photo as an `LlmImage`:
a JPEG, PNG, GIF or WebP image, base64-encoded without a `data:` prefix.
Capturing the photo is up to the app ([#180](https://github.com/Mosaic-Labs-Dev/vanilla/issues/180)).

The marker sends the question prompt and fixed rubric as JSON text, with the
photo attached to the same message through `LlmMessage.images`. The reply is
checked with the same [result contract](../../../../docs/decisions/0074-marking-result.md)
as [free-text marking](free-text.md): exactly one mark per rubric item
([ADR-0039](../../../../docs/decisions/0039-per-item-marking.md)), read by `itemId`.
One correction is requested for an invalid reply; after that, `LlmOutputError`
is raised and no mark is awarded.

## Unsupported input

The result is `{ status: "marked", result }` or `{ status: "unsupported", reason }`.
A photo is only sent to a client whose `supportsImages` is `true`. A client
that leaves it unset is treated as text-only and is never called. A client
that declares support but whose model or provider still refuses the image
throws `UnsupportedInputError`, which also yields `unsupported`. An unsupported
photo never receives a score; the app can ask the student to type the answer
instead and use `markFreeText`.

## Confidence

Each part keeps the `markingConfidence` the model reported. No photo
adjustment is applied: there is no paired evidence yet on whether marking
from a photo is more or less reliable than marking typed text
([#438](https://github.com/Mosaic-Labs-Dev/vanilla/issues/438)), or on how
accurately students' own models read arbitrary phone photos
([#379](https://github.com/Mosaic-Labs-Dev/vanilla/issues/379)). The marker
leaves the proposed [confidence weight](../../../../docs/parameters.md#c29)
unset and makes no ability or memory update.
