# ADR-0153: Keep lecture sections with no items and flag them for review

- **Status:** Proposed
- **Date:** 2026-12-18
- **Deciders:** vishnu72-dev
- **Supersedes:** [ADR-0122](0122-section-gap-coverage.md)
- **Superseded by:** None
- **Parameters:** [A5](../parameters.md#a5) (unchanged rule; a gap is now kept, not refused)

## Context

Extraction reports each lecture section that produced no items (rule [A5](../parameters.md#a5)). [ADR-0122](0122-section-gap-coverage.md) had the SQLite map store refuse a course with any such gap, so a single empty section kept the whole course out of the store. [#436](https://github.com/Mosaic-Labs-Dev/vanilla/issues/436) asked whether to keep refusing or to store the gaps with an explicit coverage state. The same question for past-paper parts was settled as "keep and flag" in [ADR-0152](0152-keep-off-syllabus-paper-parts.md).

## Decision

Keep and flag (decided by V on 2026-12-18 in #436).

1. `MapStore.save` stores a course with lecture-section gaps. Each gap's file, heading and page range is saved in order in `uncovered_sections` (migration 0076).
2. `courses.coverage_checked` records whether extraction reported its gaps. `MapStore.uncoveredSections()` returns the list, which can be empty, for a checked course, and `null` for an older course whose coverage is unknown. An unknown state is never shown as complete.
3. A gap that names a file outside the course, or a malformed gap list, is still refused before any write.

## Alternatives

- **Keep refusing (ADR-0122):** no schema change, but most real uploads would stay out of the store.
- **Drop the gaps:** loses the evidence that something was missed.

## Consequences

- Migration 0076 adds a column and a table. They can't be removed, only left unused.
- Gaps are kept for review. Showing them in the course review and re-extracting a section are separate work.

## Rollback

Revert this ADR's PR so that saving refuses gaps again. Leave migration 0076 in place, as ADR-0148 requires.
