# Publishing a course map

[MapStore.save](map-store.ts) validates a new publication before opening the write transaction. A prerequisite cycle cannot define a course order. When the extraction result includes its coverage report, every surviving item also needs a source pointer and a nonblank quotation. Only extraction has the source pages to verify the quotation against the original text.

Keep [structural checks](map-data.ts) shared with the reader. Older stage-by-stage inputs can lack the coverage report and source evidence. Continue reading saved courses without rewriting them. A failed publication must leave the stored course untouched.

See [#589](https://github.com/Mosaic-Labs-Dev/vanilla/issues/589) and [ADR-0009](../../../../docs/decisions/0009-map-prerequisite-web.md).
