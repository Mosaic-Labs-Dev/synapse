# Saving an extracted course

Use `MapStore` from `@vanilla/core` with an `openDatabase` connection and the learner’s existing SQLite ID. Pass the full [extraction result](../extraction/extract.ts) to `store.save`. Selecting only the stored fields would hide any uncovered sections from the publication check.

```ts
const store = new MapStore(db, learnerId);
await extractMap(llm, documents, emptyMap(), { save: store.save });

const items = storedCourseItems(store, estimates);
const next = pickNext({ ...context, items });
```

- `files` contains each confirmed file name, kind, number and year. An inferred syllabus can have no file. The store retains the supplied references and page numbers. It receives no file bytes, paths or content hashes.
- `uncoveredSections` lists the lecture sections with no extracted item under [A5](../../../../docs/parameters.md#a5). Only an empty array passes when the field is present. A nonempty array or malformed value, including explicit `undefined`, rejects the save before any write. A nonempty list of well-formed gaps throws `UncoveredSectionsError`, whose `sections` give each gap's file, heading and pages ([ADR-0122](../../../../docs/decisions/0122-section-gap-coverage.md)). Keep the files and diagnostics for repair. An empty list means the extractor reported no gaps. It cannot establish that the extractor found every section.
- `map` contains the surviving items, edges and learn-together groups. Each entry in `merges` keeps the original item for [undo](../extraction/merge.ts). A learn-together group does not add a directed prerequisite.
- `papers` contains the [validated results](../extraction/past-papers.ts) in extraction order. A part with no primary tag is saved as a gap and must be listed in `unmapped`; rejected tags are reported, not stored. A primary tag the model guessed is marked `guessed` and names exactly one item until the student checks it ([ADR-0149](../../../../docs/decisions/0149-guess-missing-paper-tags.md), [migration 0071](../../migrations/0071_guessed_paper_tags.sql)). Parts keep the share of the paper when answered. Item shares are checked and reconstructed from primary tags under [C36](../../../../docs/parameters.md#c36). Validate own entries, including [keys that match object properties](https://github.com/Mosaic-Labs-Dev/vanilla/issues/293). A missing or nonnumeric allocation prevents publication.
- `estimates` is a map keyed by original extraction ID. For each item supply `marks` at stake and a reference `difficulty` in logits. The [selector adapter](../selector/stored-items.ts) requires both. The caller supplies beliefs and the rest of the [scoring context](../selector/score.ts) for this same learner.

Older callers may still supply [`MapData`](map-data.ts) without `uncoveredSections`. Their coverage is unknown. `store.read()` returns `MapData` or `null` when the learner has no course. Migration 0004 records no coverage state, so every read leaves coverage unknown, even after an explicitly empty list at save time. Never infer `[]` from an absent field. `store.readMap()` skips the papers and diagnostics.

Failures during the write roll back to its own savepoint. A second course must wait for the [incremental update](https://github.com/Mosaic-Labs-Dev/vanilla/issues/140). Do not delete existing rows to retry.

The [section guard](https://github.com/Mosaic-Labs-Dev/vanilla/issues/435) is interim while [#436](https://github.com/Mosaic-Labs-Dev/vanilla/issues/436) considers storing the evidence. For [upload integration](https://github.com/Mosaic-Labs-Dev/vanilla/issues/417), repeat the [file-backed cases](../../test/map-store.test.ts) with zero, one and multiple gaps and valid paper tags. Check the failure path on a fresh and an existing course. Coordinate any forward migration with the [paper diagnostics decision](https://github.com/Mosaic-Labs-Dev/vanilla/issues/429).

[Migration 0004](../../migrations/0004_course_map.sql) is additive and can run on a populated 0002 store. It leaves version 0003 for the [learner record](https://github.com/Mosaic-Labs-Dev/vanilla/pull/235). A missing SQLite course does not imply a missing legacy file. Leave those files intact for [explicit import](https://github.com/Mosaic-Labs-Dev/vanilla/issues/149). This core API leaves existing web and MCP readers unchanged. See [ADR-0088](../../../../docs/decisions/0088-initial-sqlite-map.md) for the proposed transition.

## Past-paper wording and the timed-conditions choice

Each paper part also keeps its printed marks and its full wording ([#402](https://github.com/Mosaic-Labs-Dev/vanilla/issues/402), [migration 0070](../../migrations/0070_paper_text_marks_reservation.sql)). Extraction asks the model for the part's first and last words as printed, and [`fullTexts`](../extraction/past-papers.ts) cuts the wording from the paper's own page text between them. When the words aren't found exactly, the full text is `null`: it is never the model's rewording. The text stays in the student's local file; whether it may be kept at all is open in [#406](https://github.com/Mosaic-Labs-Dev/vanilla/issues/406).

The student chooses per paper to save it for timed conditions or to allow direct practice ([ADR-0044](../../../../docs/decisions/0044-reserve-past-papers-use-isomorphs.md)). `store.setPaperReservation(fileName, "timed" | "practice" | null)` records it on the paper's `source_files` row. Neither choice is preselected ([C30](../../../../docs/parameters.md#c30)), so a new paper starts unset. `store.paperParts()` returns each paper's parts with the choice, and `store.reservedPaperParts()` returns every part that must not be shown or used as a style example: those of saved papers and of papers with no choice yet.

## Source page text

`store.save` also writes the text of each uploaded page from the save payload's `sourcePages` to `source_page_texts` (migration 0040, [#707](https://github.com/Mosaic-Labs-Dev/vanilla/issues/707)), in the same savepoint as the map. Blank pages are not stored. `new SourcePages(db).cited(learnerId, fileName, pages)` returns the stored text of an item's cited pages, in page order, leaving out pages it doesn't have. Pass the store to `generateCheckedTextLesson` as `{ sourcePages }` so the lesson review reads them ([ADR-0103](../../../../docs/decisions/0103-text-lesson.md)). The text is course material and stays in the learner's own store ([ADR-0006](../../../../docs/decisions/0006-per-student-data-only.md)).
