# Build a course from a folder

For the local development app, use a fresh private data directory. Set `SYNAPSE_DATA_DIR` to that directory and follow [the web setup](../../README.md#run-the-web-app). The server listens on the IPv4 loopback interface. Open [the local page](http://127.0.0.1:3000) in a modern browser.

1. Choose a folder or individual files. Use distinct names, readable text PDFs or UTF-8 text files. Include lectures, optionally a syllabus and past papers. Scans and diagrams require separate work in [#44](https://github.com/Mosaic-Labs-Dev/vanilla/issues/44).
2. Choose **Sort files**. This sends filenames and excerpts to your configured provider. Full page text for selected materials goes to that provider during extraction. Model calls may cost money, even for a cancelled run. Use only material you can share. [Local embeddings](../../docs/decisions/0073-local-embedding-model.md) need a first download.
3. Review file types, lecture numbers, missing files and exam years. Exclude unrelated files, mark schemes and supervision sheets. These last two file types have no dedicated reader in this workflow. Numbered lectures run first. Ties and unnumbered lectures retain their upload order.
4. Confirm to start extraction. If there is no syllabus, check the inferred topics after prerequisite validation. Cancel if the outline looks wrong. A paper without a year or a lecture without grounded coverage will stop the run. Check the inputs before retrying.
5. After saving, open **View updated status** for the counts. The app never replaces an existing `dev.json`, even if it has an empty map. Adding later lectures is [#140](https://github.com/Mosaic-Labs-Dev/vanilla/issues/140).

## Data and limitations

The [initial writer](../core/src/store/initial-course.ts) uses a temporary file and a hard link on the same filesystem. Use a directory that supports hard links. Once the file exists the app cannot publish a second version. A process crash may leave a private temporary file. If the connection drops while saving, check status before retrying.

The course file includes extracted quotations, paper parts and local evidence under `extraction`, including the syllabus, merge records and validation log. Keep the whole file private. The normal development reader exposes only map, learner and queue. A later whole-record rewrite through the legacy store would discard the extra evidence. Preserve the original file for [SQLite map storage](https://github.com/Mosaic-Labs-Dev/vanilla/issues/148). The upload never modifies the SQLite learner.

This is a local playtest for small trusted courses. Files are buffered in memory. There is no spend limit, upload quota, resumable job or guarantee of model accuracy. Use one upload at a time. The web route checks browser origin, with no authentication for other local programs. Keep the server on a trusted device. The [shared confirmation screen](https://github.com/Mosaic-Labs-Dev/vanilla/issues/121) will cover reserving papers. This action does not present paper questions for practice.

## Offline checks

Run `npm test -- packages/core/test/extract.test.ts packages/web/test/upload.test.ts` from the repository root. The [synthetic course](../core/test/fixtures/geometry/README.md) supplies model replies and page text. The HTTP tests replace PDF decoding. Neither test needs a key, a model download or real study material. See [ADR-0085](../../docs/decisions/0085-initial-upload.md) for the scope and reversal plan.
