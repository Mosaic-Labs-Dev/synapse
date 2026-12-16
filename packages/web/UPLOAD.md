# Build a course from a folder

For the local development app, use a fresh private data directory. Set `SYNAPSE_DATA_DIR` to that directory and follow [the web setup](../../README.md#run-the-web-app). The server listens on the IPv4 loopback interface. Open [the local page](http://127.0.0.1:3000) in a modern browser.

1. Choose a folder or individual files. Use distinct names, readable text PDFs or UTF-8 text files. Include lectures, optionally a syllabus and past papers. The local app lists and skips other file types, including `.DS_Store`. Scans and diagrams require separate work in [#44](https://github.com/Mosaic-Labs-Dev/vanilla/issues/44).
2. Choose **Sort files**. This sends filenames and excerpts from every `.pdf` and `.txt` file in the selection to your configured provider, including files in subfolders. Remove sensitive files before choosing the folder. Full page text for confirmed materials goes to that provider during extraction. Model calls may cost money, even for a cancelled run. [Local embeddings](../../docs/decisions/0073-local-embedding-model.md) need a first download.
3. Review file types, lecture numbers, missing files and exam years. Exclude unrelated files, mark schemes and supervision sheets. These last two file types have no dedicated reader in this workflow. Numbered lectures run first. Ties and unnumbered lectures retain their upload order.
4. Confirm to start extraction. The development app does not perform the [online syllabus search](../../docs/decisions/0023-find-missing-syllabus-online.md). If you omit the syllabus, check the inferred topics after prerequisite validation. Cancel if the outline looks wrong. The saved syllabus records its source as `inferred`.
5. Review any coverage warnings by filename before opening **View updated status**. The app never replaces an existing `dev.json`, even if it has an empty map. Adding later lectures is [#140](https://github.com/Mosaic-Labs-Dev/vanilla/issues/140).

## Reviewing coverage

After a successful upload the development page shows counts of empty sections for each affected file. Inspect the evidence under `extraction` in the private `dev.json` for [re-extraction](../../docs/decisions/0050-extraction-pipeline.md).

- `uncoveredSections` records each section without items, including its filename, title and pages.
- Each supplied paper part needs a primary tag. Every primary and secondary tag must refer to an item in the final map. No papers are required.

The [shared extraction pipeline](../core/src/extraction/README.md) blocks publication if a part lacks a primary tag, assignments conflict or any item ID is rejected. The web app leaves `dev.json` untouched. Look for the generated `paper-review.<uuid>.json` filename in the error message and open that file in your local data directory. The browser error contains only fixed guidance and the report name. If the report cannot be saved, the message says so.

The report lists the paper filename, part ID and problem. Missing primaries and conflicting tags share one label because both leave a part unmapped. A rejected tag also lists its item ID. Check these entries against the source before retrying. Retrying repeats the extraction calls.

**Keep the report private and out of uploads.** The app omits separate question and passage fields, but the model supplies the part labels, question numbers and rejected item IDs. Those values can include private text copied from the course. Each report gets a new filename with owner-only read and write permissions on POSIX systems.

An item without a valid section or a remaining prerequisite cycle also stops publication. An independent item can have no prerequisites. A missing exam year, an ungrounded quote, an invalid section reference, overlapping item IDs, duplicate part IDs in a paper or no lecture items at all will stop publication. Check the files before retrying. To repeat an upload after publication, keep the original course intact and start in a fresh private directory.

## Data and limitations

The [initial writer](../core/src/store/initial-course.ts) uses a temporary file and a hard link on the same filesystem. Use a directory that supports hard links. Once the file exists the app cannot publish a second version. A process crash may leave a private temporary file. If the connection drops while saving, check status before retrying.

The course file includes extracted quotations, paper parts and local evidence under `extraction`, including the syllabus, merge records and validation log. Keep the whole file private. The normal development reader exposes only map, learner and queue. A later whole-record rewrite through the legacy store would discard the extra evidence. Preserve the original file for [SQLite map storage](https://github.com/Mosaic-Labs-Dev/vanilla/issues/148). The upload never modifies the SQLite learner.

This is a local playtest for small trusted courses. Files are buffered in memory. There is no spend limit, upload quota, resumable job or guarantee of model accuracy. Use one upload at a time. The web route checks browser origin, with no authentication for other local programs. Keep the server on a trusted device. The [shared confirmation screen](https://github.com/Mosaic-Labs-Dev/vanilla/issues/121) will cover reserving papers. This action does not present paper questions for practice.

## Offline checks

Run `npm test -- packages/core/test/extract.test.ts packages/web/test/upload.test.ts packages/web/test/main.test.ts packages/web/test/llm-anthropic.test.ts` from the repository root. The [synthetic course](../core/test/fixtures/geometry/README.md) supplies model replies and page text. The HTTP tests replace PDF decoding. The Anthropic adapter uses [streaming for long requests](https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/typescript#long-requests). Its tests run the installed SDK against a simulated event stream. These checks need no key, model download or real study material. See [proposed ADR-0085](../../docs/decisions/0085-initial-upload.md) and [#271](https://github.com/Mosaic-Labs-Dev/vanilla/issues/271) for the scope and reversal plan.
