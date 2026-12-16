# Saving an extracted course

Use `MapStore` from `@synapse/core` with an `openDatabase` connection and the learner’s existing SQLite ID. Pass `store.save` as the completion callback for extraction, or await it directly with the checked outputs from each stage.

```ts
const store = new MapStore(db, learnerId);
await store.save({ files, syllabus, map, merges, linkLog, papers });

const items = storedCourseItems(store, estimates);
const next = pickNext({ ...context, items });
```

- `files` contains each confirmed file name, kind, number and year. An inferred syllabus can have no file. The store retains the supplied references and page numbers. It receives no file bytes, paths or content hashes.
- `map` contains the surviving items, edges and learn-together groups. Each entry in `merges` keeps the original item for [undo](../extraction/merge.ts). A learn-together group does not add a directed prerequisite.
- `papers` contains the [validated results](../extraction/past-papers.ts) in extraction order. Every part must have a primary tag and no rejected tags. Parts keep the share of the paper when answered. Item shares are checked and reconstructed from primary tags under [C36](../../../../docs/parameters.md#c36). Validate own entries, including [keys that match object properties](https://github.com/Mosaic-Labs-Dev/vanilla/issues/293). A missing or nonnumeric allocation prevents publication.
- `estimates` is a map keyed by original extraction ID. For each item supply `marks` at stake and a reference `difficulty` in logits. The [selector adapter](../selector/stored-items.ts) requires both. The caller supplies beliefs and the rest of the [scoring context](../selector/score.ts) for this same learner.

`store.read()` returns the complete data or `null` when the learner has no course. `store.readMap()` skips the papers and diagnostics. A failed save rolls back to its own savepoint. A second course must wait for the [incremental update](https://github.com/Mosaic-Labs-Dev/vanilla/issues/140). Do not delete existing rows to retry.

[Migration 0004](../../migrations/0004_course_map.sql) is additive and can run on a populated 0002 store. It leaves version 0003 for the [learner record](https://github.com/Mosaic-Labs-Dev/vanilla/pull/235). A missing SQLite course does not imply a missing legacy file. Leave those files intact for [explicit import](https://github.com/Mosaic-Labs-Dev/vanilla/issues/149). This core API leaves existing web and MCP readers unchanged. See [ADR-0088](../../../../docs/decisions/0088-initial-sqlite-map.md) for the proposed transition.
