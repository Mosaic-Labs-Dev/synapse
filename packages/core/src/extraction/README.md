# Checking an extracted course

[Issue 138](https://github.com/Mosaic-Labs-Dev/vanilla/issues/138) sets two points at which the shared [extraction pipeline](extract.ts) can check a course.

1. While each uploaded lecture is available, check that each extracted item belongs to a valid section. [`checkLectureItems`](lecture-items.ts) discards page numbers beyond the end of the lecture. The normalised quote must match a fragment on at least one remaining cited page. If no cited page remains, the quote fails. Check these results before merging can remove the evidence. A section with no item is a separate coverage warning under [A5](../../../../docs/parameters.md#a5).
2. Before calling the save callback, check the final directed prerequisites for cycles and check every supplied paper part against surviving items. Each part needs a primary tag. Rejected or unresolved tags block publication. When a part is tagged more than once, inspect every row. Equivalent primary and secondary sets count once. Conflicting assignments leave the part unmapped with no item shares. Keep paper diagnostics for review. No supplied papers means no paper tags are required.

An independent item needs no prerequisite. Learning together creates no directed edge. See [ADR-0009](../../../../docs/decisions/0009-map-prerequisite-web.md), [A2](../../../../docs/parameters.md#a2) and [A6](../../../../docs/parameters.md#a6). A failed check must leave the previous course intact.

## Calling the final check

Use [`extractMap`](extract.ts) for a complete upload. It requires at least one item across the lectures, unique item IDs across the course and unique part IDs within each paper. [`checkLinks`](links.ts) excludes unknown endpoints and builds learn-together groups from surviving items.

[`validateExtractedMap`](validate.ts) assumes those checks have run. It checks for cycles, requires source pages and a nonblank quote on each surviving item, and checks tags for the supplied parts. An empty problem list cannot establish that a quote matched the upload or that every original item belonged to a section.

Keep the validation error private. Its paper results contain question text, and identifiers can contain arbitrary model output. The [local web app](../../../web/UPLOAD.md#reviewing-coverage) sends fixed guidance and, when available, the generated report name in the error response.
