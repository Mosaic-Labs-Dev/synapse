# ADR-0085: Save the first completed course from a local web upload

- **Status:** Proposed (pending human review in [#271](https://github.com/Mosaic-Labs-Dev/vanilla/issues/271))
- **Date:** 2026-12-16
- **Deciders:** Pending
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None added. The [pipeline](0050-extraction-pipeline.md) supplies the stages and checks.

## Context

The development app can [read a course](../../packages/web/src/app.ts). The [offline example](../../packages/core/test/course-fixture.test.ts) shows the individual calls for all the extraction stages. [SQLite map storage](https://github.com/Mosaic-Labs-Dev/vanilla/issues/148) and [incremental updates](https://github.com/Mosaic-Labs-Dev/vanilla/issues/140) are separate work.

## Decision

We will offer a first upload on the local development page. Name skipped files and show the supported files' classifications for confirmation before extraction. Use the [configured model](0016-extraction-on-students-own-model.md) and [local embeddings](0073-local-embedding-model.md). Process incoming file bytes in memory.

The development adapter has no web search. Disclose this before upload. Without an uploaded syllabus, ask the student to confirm an inferred outline after link validation. Keep its source as `inferred`. The [official syllabus search and confirmation](0023-find-missing-syllabus-online.md) still require a search-capable client.

[Shared core](0064-share-everything-thin-platform-adapters.md) will assemble the map and the evidence for it, including [reversible merges](0018-merge-cautiously.md), link checks and paper tags. Publish the complete result once, in the development store's existing format, only if the destination is absent. Never replace an earlier file. The empty learner and queue satisfy the [development reader](../../packages/core/src/store/json-file-store.ts). The [SQLite transition](https://github.com/Mosaic-Labs-Dev/vanilla/issues/233) reads only the map and queue from this file.

See [running the development upload](../../packages/web/UPLOAD.md) for supported file types, limitations and offline checks.

Follow the [coverage checks](0050-extraction-pipeline.md) in [A5](../parameters.md#a5) and [A6](../parameters.md#a6). For [#138](https://github.com/Mosaic-Labs-Dev/vanilla/issues/138), distinguish a section with no item from an item with no valid section. Save empty sections and show counts by filename after saving. An orphan item or a remaining directed prerequisite cycle blocks publication. After tagging, require a primary tag for every supplied paper part and verify all tag targets against the final items. Treat conflicting tag rows for a part as unmapped. Equivalent rows count once. Keep unmatched parts and rejected tags in the [validation error](../../packages/core/src/extraction/extract.ts) for trusted callers. Leave any saved course untouched.

For a paper tag failure, the [local development app](../../packages/web/src/upload.ts) writes a private report containing only the paper filename, part ID, a fixed problem label and any rejected item ID. The [paper reader](../../packages/core/src/extraction/past-papers.ts) derives part IDs from model-supplied question numbers and labels and accepts arbitrary strings as tag IDs. Even without separate question, answer or passage fields, identifiers can contain copied course text. Display only a generated report filename and fixed guidance in the browser error. If the report cannot be written, keep publication blocked and report the failure without a local path. This can require a repeat upload. SQLite import of older records remains a [separate decision](https://github.com/Mosaic-Labs-Dev/vanilla/issues/429). Preserve the [checks](../../packages/core/test/extract.test.ts) against an empty map, ungrounded quotations, invalid section references and ambiguous IDs.

## Alternatives considered

- Wait for SQLite map storage. This avoids a transition format but keeps the upload workflow untested.
- Update an existing file. That would need a policy for reconciling identifiers and learner history, plus protection against concurrent writes.

## Open publication decision

[Review #539](https://github.com/Mosaic-Labs-Dev/vanilla/issues/539) must settle the treatment of incomplete papers before rollout. [#437](https://github.com/Mosaic-Labs-Dev/vanilla/issues/437) reports unmapped parts in all four papers across two local courses. The historical counts have not been reproduced on this revision. Blocking an entire course for a single legitimate omission could make all four papers unusable. A missing secondary item earns no share under [C36](../parameters.md#c36), but it still violates the current all-tags requirement in #138.

Alternatives include treating rejected secondary tags as review warnings or keeping an incomplete draft separate from a published map. Neither permits silently allocating marks to a different item. A local diagnostic file contains private identifiers. Keep it under the same protection as the source course. It cannot restore a failed run. [#137](https://github.com/Mosaic-Labs-Dev/vanilla/issues/137) addresses resumption.

## Consequences

The web action is for a fresh local development directory. Derived text including passages and paper parts stays there. Protect it like the original course. Rerunning after an interruption starts over until [#137](https://github.com/Mosaic-Labs-Dev/vanilla/issues/137). Disable the action by removing the upload route and its page controls. Keep any completed files for inspection or explicit import.

## Sources

- [Extraction stages and review criteria](0050-extraction-pipeline.md) and the [geometry replay](../../packages/core/test/fixtures/geometry/README.md).
- The first-upload boundary and transition format are design judgements pending review. The replay cannot establish [extraction accuracy](https://github.com/Mosaic-Labs-Dev/vanilla/issues/139).
