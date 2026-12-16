# ADR-0138 · Teach from a fresh upload and recent study

- **Status** Proposed for [human review #653](https://github.com/Mosaic-Labs-Dev/vanilla/issues/653)
- **Date** 2026-12-16
- **Deciders** Pending human review
- **Scope** Local study in [#652](https://github.com/Mosaic-Labs-Dev/vanilla/issues/652). Extends [ADR-0085](0085-initial-upload.md). Replaces the introduction, request disposal and ordering proposals in [ADR-0134](0134-guided-activities.md) for the disclosed study path.
- **Parameters** [A33, C35, C97–C99](../parameters.md)

## Context

A learner starting a new subject wants teaching before repeated assessment. They assume prerequisites outside the course, want to redirect the tutor and want questions in familiar forms. The application has no initial subject, built-in curriculum, prior attempts or worked content. Separate synthetic examples exercise the test server.

## Proposed flow

1. Read supported files from a folder, ZIP or individual selection. Inspect archive metadata and checksums in memory. Never materialise entry paths. The [reader](../../packages/web/src/archive.ts) implements stored and deflated ZIP32 entries using the [ZIP format](https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT) §§4.3 and 4.4. Reject unsupported structures, unsafe paths and overlapping entries. Keep [review and cancellation](../../packages/web/UPLOAD.md).
2. Optionally send entire PDFs inline before classification using OpenAI Responses. Require a corresponding record for every physical page in order. Retain selectable text and distinguish model transcriptions. Page matching can establish the origin of text. It cannot validate a transcription or a schematic. Use a verbatim visual excerpt from a cited page when available. Past-paper style tags (format, notation, demand, scaffolding, diagram use and structure) reach practice through primary items. Keep original question wording and private answers out of style tags.
3. Extract a path from syllabus topic through section, any meaningful intermediate groups and subtopic down to an atomic item. Keep arbitrary depth. Existing records may only have subtopics. Keep prerequisite links separate. Each branch counts tested leaves and takes the mean of their latest grades. An untested branch has zero tested leaves and no score. Never inject a zero grade or change the IRT prior. These summaries describe observed work, with no claim of calibrated mastery.
4. For a fresh model choice, this proposal originally preferred fewer attempts, then satisfied prerequisites and weaker estimated ability. The current trial applies [ADR-0139](0139-guided-continuity.md) and [C100](../parameters.md#c100) to non-due items instead. Treat alternative prerequisites as a group. Ambiguous edges do not gate order. Existing due-card and partial-recall handling take precedence. Include the preceding item, a different topic and a named match when possible. Apply the requested teaching policy in C98. The model chooses a compatible format and supplies a validated activity. Only submitted assessments update the record. Keep the [recall limitations](0134-guided-activities.md) and #313 in view.
5. Disclose the optional introduction before upload and the use of recent context before study. Keep the introduction with the local course. Scope pending questions and grades to the resulting snapshot. Persist preceding lessons and their requests with the next question in its private digest. Retain the original record reader. C97 limits recent history before C102 selects only relevant prompts and their associated requests, grades and available corrections. Exclude prior answer bodies, original keys, rubrics and file metadata. Free-text marking gets the submitted answer, question, diagram and private criteria. Never treat a tutor request, introduction or course text as a grading rule. OpenAI requests set `store: false`. Provider processing and retention rules still apply.
6. For schematics, accept only [declared symbols and pin layouts](../../packages/core/src/circuit.ts). The [renderer](../../packages/ui/assets/figure.mjs) draws SVG from data. Shared pins and taps are connected. Crossing wires without a pin stay separate. Geometry checks cannot confirm physical correctness or solve a circuit.

## Alternatives and evidence

A context-free approach discloses less but loses continuity. Teaching from a fixed example set would make topic coverage depend on what shipped with the app. Parsing only text drops drawings and scans. Optional vision adds cost and potential transcription errors. Large or unclear inputs can fail before review. Keep the model's quota under the learner's control.

[Two unrelated uploads](../../packages/web/test/study-flow.test.ts) exercise introduction, lesson, redirection, question, restart, repeated answer and remediation. [ZIP tests](../../packages/web/test/archive.test.ts), [PDF tests](../../packages/web/test/pdf-vision.test.ts) and [symbol tests](../../packages/core/test/circuit.test.ts) isolate the boundaries. These checks use synthetic data with controlled replies. Check generated connections, item coverage, actual costs and learning outcomes separately before wider adoption.

[Study #662](https://github.com/Mosaic-Labs-Dev/vanilla/issues/662) tracks the unverified context window, teaching and rotation sequence, memory reserve and serial dispatch. [One prompt comparison](../research/655-study-context.md) cannot choose a history length. Neither ordering tests nor ZIP rejection tests measure student outcomes or peak import memory. Keep the policies provisional pending #653 and #656.

## Withdrawal

Disable visual reading and stop requesting study context. Restore the previous selection and upload policies from f4c4e88 on a reviewed branch from dev. Keep the profile-aware digest, nested map reader, annotated question reader and figure support for existing questions. Preserve migration 0014, SQLite receipts, attempts and the original course directory. A direct downgrade can strand pending questions.
