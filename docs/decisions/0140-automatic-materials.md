# ADR-0140 · Prepare the course in the background

- **Status** Proposed for [human review #658](https://github.com/Mosaic-Labs-Dev/vanilla/issues/658) in [#636](https://github.com/Mosaic-Labs-Dev/vanilla/pull/636)
- **Date** 16 December 2026
- **Scope** The local guided app. Revises the confirmation steps in [ADR-0050](0050-extraction-pipeline.md), [ADR-0085](0085-initial-upload.md) and [ADR-0139](0139-guided-continuity.md). Reviewed callers keep the original interface.
- **Parameters** [A33, C35, C46, C99 and C103](../parameters.md)

## Why

[The old flow](https://github.com/Mosaic-Labs-Dev/vanilla/tree/2c3c748) required learners to edit file classifications, then approve an inferred syllabus. It rejected both practice sheets and marking guidance. A failed stage returned to file selection. [#657](https://github.com/Mosaic-Labs-Dev/vanilla/issues/657) records the requested changes. The learner also reported the unexpected return after lecture reading. The triggering error on that machine is unknown.

## Proposal

1. **One submission.** Next starts the local app's automatic path. Document names and text go to the configured model. An unchecked choice allows whole PDFs to go to OpenAI for visual reading. The checkbox covers PDF images only. Keep the introductory questions optional. Show a short guide to tutor requests and sound during real processing. Do not delay completion. Show only filtered lecture and syllabus headings in the preview.
2. **Use evidence appropriate to each source.** [The reader](../../packages/core/src/extraction/lecture-items.ts) checks one document per request. Supervisions contribute tasks and methods. Schemes contribute positive criteria, reasoning and checks. Require evidence on the indicated pages. Omit answer-only material and copied examples. Only lectures may supply a new recall target. Process lectures first so a duplicate normally retains instructional provenance. No pairing by year or assignment of exam shares to supplementary documents. Unknown exam years stay unknown. Keep candidates with no grounded skills out of topic inference. An absent or competing syllabus triggers inference. No web search.
3. **Surface gaps without asking for metadata.** Report unreadable files, missing or overlapping numbers, unused material and possible duplicate topics under a short disclosure. If the local comparison model fails, continue from the label shortlist and the existing model judge. Never repeat a failed judge as an embedding fallback. An incomplete course may miss a topic or present it twice. Keep original provenance and existing reviewed API behaviour.
4. **Recover without publishing a partial write.** Check page references, quoted evidence and schema together inside the [existing single correction](../../packages/core/src/llm/json.ts). After failure preserve the selected files and introduction on this page. Offer explicit retry or file changes. Clear classifications when none is usable. Unchanged validated extraction steps can resume. Retain the current opted-in visual readings in process, keyed by selection and SHA-256 of PDF bytes. Never reuse them when permission is off. A new selection submitted, success or restart clears them. The existing writer prevents overwriting an earlier course.

## Checking pages independently

[Issue #659](https://github.com/Mosaic-Labs-Dev/vanilla/issues/659) reproduces a blind spot in the existing A5 check. A synthetic two-page source with an entirely omitted second section gave no warning on a3e4a6a. Compare original readable pages against the surviving items from each teaching source before duplicate removal, even when reusing checked outputs. A claimed range alone is insufficient. Report the pages without matching evidence under Upload details and retain their numbers locally. This introduces no new model requests, grade or mastery threshold. Non-teaching pages may also be listed. Keep [#452](https://github.com/Mosaic-Labs-Dev/vanilla/issues/452) separate. Withdrawing this diagnostic only requires omitting the optional page comparison and count. Keep the saved records.

## Evidence and limits

[Mixed materials](../../packages/web/test/automatic-upload.test.ts), [visual retries](../../packages/web/test/pdf-vision.test.ts), [file gaps](../../packages/web/test/upload.test.ts), [key screening and repairs](../../packages/core/test/practice-materials.test.ts) and [browser checks](../../packages/web/test/course-browser.mjs) use synthetic material. They establish software behaviour only. Source matching cannot establish a correct interpretation. Filters cannot prevent every paraphrase, misclassification or disclosure of personal data. A competing syllabus might have been the right one. A collapsed notice can be missed. Evaluate whether people understand what they share before wider distribution.

## Alternatives and withdrawal

Manual classification for every file or exceptions alone would give more control, with additional setup. Before integration omit the change. After integration restore the reviewed panel, controller, presentation rules and smoke test together from 2c3c748 on a reviewed dev-based branch. Stop requesting automatic mode. Retain readers for all source kinds, saved maps, profile resolution, grades, lessons, card history and migrations 0014–0015. No deletion or reconstruction of a saved course is required.
