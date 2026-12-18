# Checking an extracted course

[Issue 138](https://github.com/Mosaic-Labs-Dev/vanilla/issues/138) sets two points at which the shared [extraction pipeline](extract.ts) can check a course.

1. While each uploaded lecture is available, check that each extracted item belongs to a valid section. [`checkLectureItems`](lecture-items.ts) discards page numbers beyond the end of the lecture. The normalised quote must match a fragment on at least one remaining cited page. If no cited page remains, the quote fails. Check these results before merging can remove the evidence. A section with no item is a separate coverage warning under [A5](../../../../docs/parameters.md#a5).
2. Before saving, check the final directed prerequisites for cycles and the surviving items for source evidence. Report missing and rejected paper tags separately. Only the lecture and prerequisite problems block publication.

[ADR-0151](../../../../docs/decisions/0151-guess-missing-paper-tags.md) governs paper coverage. The [reader](past-papers.ts) checks every tag row for a supplied part against the surviving items. Equivalent primary and secondary sets count once. Conflicting assignments leave the part without a primary and trigger the same guess as a missing assignment. The student can accept a guess, change it or leave a gap. Without review the guess stays marked. Gaps receive no share under [C36](../../../../docs/parameters.md#c36).

An independent item needs no prerequisite. Learning together creates no directed edge. See [ADR-0009](../../../../docs/decisions/0009-map-prerequisite-web.md), [A2](../../../../docs/parameters.md#a2) and [A6](../../../../docs/parameters.md#a6). A failed check must leave the previous course intact.

## Calling the final check

Use [`extractMap`](extract.ts) for a complete upload. It requires at least one item across the lectures, unique item IDs across the course and unique part IDs within each paper. [`checkLinks`](links.ts) excludes unknown endpoints and builds learn-together groups from surviving items.

[`validateExtractedMap`](validate.ts) assumes those checks have run. It checks for cycles, requires source pages and a nonblank quote on each surviving item, and checks tags for the supplied parts. Pass the original lectures by filename, as `extractMap` does, to verify each surviving quote against the cited pages again. Only the pre-merge check can catch an orphan that was later merged away.

If another problem blocks publication, keep the validation error private. Its paper results contain question text, and identifiers can contain arbitrary model output. The [local web app](../../../web/UPLOAD.md#reviewing-coverage) sends fixed guidance and, when available, the generated report name in the error response.
