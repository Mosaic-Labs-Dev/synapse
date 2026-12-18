# ADR-0122: Refuse courses with section gaps and name the gaps, without storing coverage state yet

- **Status:** Proposed (pending human review in [#436](https://github.com/Mosaic-Labs-Dev/vanilla/issues/436))
- **Date:** 2026-12-16
- **Deciders:** Pending
- **Supersedes:** None
- **Superseded by:** [ADR-0153](0153-keep-lecture-section-gaps.md)
- **Parameters:** [A5](../parameters.md#a5)

## Context

The first-upload extractor reports lecture sections that yielded no items in `uncoveredSections` ([A5](../parameters.md#a5)). [ADR-0088](0088-initial-sqlite-map.md) added an interim guard: the SQLite map store refuses a nonempty or malformed list before writing, accepts an empty list, and accepts callers that omit the field. [Migration 0004](../../packages/core/migrations/0004_course_map.sql) stores no coverage state, so after reopening an explicit empty report and an omitted one look the same. [#436](https://github.com/Mosaic-Labs-Dev/vanilla/issues/436) asks whether that is enough before [#417](https://github.com/Mosaic-Labs-Dev/vanilla/issues/417) wires uploads to SQLite, or whether the store must keep the gaps and a coverage state (option 2 in the issue).

Three findings from the issue's reviews bear on it:

- **An empty report cannot certify completeness.** The check only sees sections the model returned. A heading omitted entirely never enters it ([extractor](../../packages/core/src/extraction/extract.ts), every review on #436).
- **Whether a gap is reported can depend on how the model splits headings.** In two runs over one lecture, one run gave a page its own heading and reported a gap; the other folded the page into the previous section and reported none ([review of 2026-12-16](https://github.com/Mosaic-Labs-Dev/vanilla/issues/436#issuecomment-7763511268), local outputs, aggregates only, **unverified** beyond those runs).
- **Gaps looked rare per section but not per upload:** 1 gap in about 170 sections over 5 runs, which would still have refused 1 of the 5 uploads (same review). These runs predate later extraction changes; [#452](https://github.com/Mosaic-Labs-Dev/vanilla/issues/452) measures this on current code.

## Decision

We will:

1. **Keep refusal as the policy for #417.** A course whose extraction reports any gap is not written to SQLite; nothing is published.
2. **Name every gap in the refusal.** The store throws `UncoveredSectionsError`, which carries each gap's file, heading and page range and lists them in its message, so the upload can show the learner exactly which material to check before retrying. Malformed reports still fail with a plain error.
3. **Not store a coverage state yet.** Distinguishing "explicitly empty" from "unknown" after reopening would add a migration and a state that the selector cannot use, because an empty report does not prove completeness and a passing retry can come from a heading being folded away. Readers continue to treat every stored course's coverage as unknown, as [the contract](../../packages/core/src/db/course-map.md) says.
4. **Revisit with #429 and #452.** If #452 shows refusals are common, or that most gaps come from heading splits rather than missed material, decide option 2 (store ordered gaps and a coverage state, withhold a partial course from selection, and allow repair before the single publication slot is used) together with the paper diagnostics in [#429](https://github.com/Mosaic-Labs-Dev/vanilla/issues/429), before live writes are enabled.

This is a judgement call with no outside evidence; it is easy to reverse because nothing is stored.

## Alternatives considered

- **Option 2 now: store the gaps and a coverage state.** Keeps repair locations after reopening and lets a partial course exist. Not picked yet: it needs decisions on selector visibility and on how a repaired course replaces a partial one under the create-only boundary in ADR-0088, and the distinction it stores does not certify completeness.
- **Option 3: write the course and drop the gaps.** Rejected in ADR-0088: a later query cannot recover what was missed.
- **Refuse without naming the gaps (the guard as merged).** Turns a refusal into a generic failure in the uploader, which leaves the learner nothing to act on (#436 reviews, row 4).

## Consequences

- #417 must catch `UncoveredSectionsError` and show its sections. It must pass the full extraction result to the store; dropping `uncoveredSections` would look like a legacy input and skip the check.
- A retry that passes may only mean a heading was folded into its neighbour. The upload should say that an empty report is not proof that all material was found.
- **Refusal is per upload.** In the early runs above, 1 upload in 5 would have been refused. If #452 finds a similar rate on current code, refusal will be a common experience, which is a reason to decide option 2 sooner.
- **Rollback:** revert the error class to a plain `Error` in `packages/core/src/db/map-store.ts`, drop its export from `packages/core/src/index.ts`, and revert its tests. No data or migration is involved.

## Sources

Design judgement, no outside source. Code and reviews: [ADR-0088](0088-initial-sqlite-map.md), [map store](../../packages/core/src/db/map-store.ts), [#435](https://github.com/Mosaic-Labs-Dev/vanilla/issues/435), [#436](https://github.com/Mosaic-Labs-Dev/vanilla/issues/436), [#452](https://github.com/Mosaic-Labs-Dev/vanilla/issues/452). The run counts in Context come from one review's local outputs and are **unverified**.
