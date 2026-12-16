# Checking an extracted course

[Issue 138](https://github.com/Mosaic-Labs-Dev/vanilla/issues/138) sets two points at which the shared [extraction pipeline](extract.ts) can check a course.

1. While each uploaded lecture is available, check that each extracted item belongs to a lecture section and its quote is on the cited pages. Do this before merging can remove the evidence. A section with no item is a separate coverage warning under [A5](../../../../docs/parameters.md#a5).
2. Before calling the save callback, check the final directed prerequisites for cycles and check every supplied paper part against surviving items. Each part needs a primary tag. Rejected or unresolved tags block publication. When a part is tagged more than once, inspect every row. Equivalent primary and secondary sets count once. Conflicting assignments leave the part unmapped with no item shares. Keep paper diagnostics for review. No supplied papers means no paper tags are required.

An independent item needs no prerequisite. Learning together creates no directed edge. See [ADR-0009](../../../../docs/decisions/0009-map-prerequisite-web.md), [A2](../../../../docs/parameters.md#a2) and [A6](../../../../docs/parameters.md#a6). A failed check must leave the previous course intact. The web app can report the kind of failure without exposing quotes, model output or private item identifiers.
