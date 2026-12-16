# Build a course from your files

For the local development app, use a fresh private data directory. Set `SYNAPSE_DATA_DIR` to that directory and follow [the web setup](../../README.md#run-the-web-app). The server listens on the IPv4 loopback interface. Open [the local page](http://127.0.0.1:3000) in a modern browser.

1. Leave the introduction blank or type one for the tutor. Choose **Next**. Drop files or choose a folder. Use lecture PDFs or UTF-8 text files, optionally a syllabus and past papers. Ordinary unencrypted ZIP32 archives can contain folders. Stored and deflated entries work. Other types and nested archives are skipped. Check for private, irrelevant and reserved files before you upload. Remove them from your selection or archive. Duplicate basenames receive numbered suffixes.
2. Review the filenames and choose **Next** to sort them. The configured provider receives names and excerpts before review, then full text for confirmed material. Charges can apply even on cancellation. With **Read scans and diagrams** selected, every selected PDF is sent in full to OpenAI before sorting, including anything later excluded. Each retry repeats that step. Use a PDF-capable model, check your provider budget and split oversized PDFs. Page notes may misread symbols or connections. Without this option Vanilla reads selectable text only.
3. Review file types, lecture numbers, missing files and exam years. Exclude unrelated files, mark schemes and supervision sheets. These last two file types have no dedicated reader in this workflow. Numbered lectures run first. Ties and unnumbered lectures retain their upload order.
4. Choose **Next** to confirm and start extraction. The development app does not perform the [online syllabus search](../../docs/decisions/0023-find-missing-syllabus-online.md). If you omit the syllabus, check the inferred topics after prerequisite validation. Cancel if the outline looks wrong. The saved syllabus records its source as `inferred`.
5. Review any coverage warnings by filename. **Next** opens [guided study](COURSE.md). The app never replaces an existing `dev.json`, even if it has an empty map. Adding later lectures is [#140](https://github.com/Mosaic-Labs-Dev/vanilla/issues/140).

For a first try, one text-based lecture PDF is enough. Classification and extraction use your configured model. Comparing items across two or more populated lectures also uses a [local model](../../docs/decisions/0073-local-embedding-model.md) that downloads on first use. A single populated lecture skips that download, even if you also include a syllabus.

## Reviewing coverage

The development page shows counts for each affected file. Inspect the evidence under `extraction` in the private `dev.json` for [re-extraction](../../docs/decisions/0050-extraction-pipeline.md).

- `uncoveredSections` records each section without items, including its filename, title and pages.
- Each entry in `papers` keeps `unmapped` part IDs and `rejectedTags` for unknown items. A part with no valid primary item contributes no item shares. Other parts keep their shares.

A missing exam year, an ungrounded quote, an invalid section reference, overlapping item IDs, duplicate part IDs in a paper or no lecture items at all will stop publication. Check the files before retrying. To repeat an upload after publication, keep the original course intact and start in a fresh private directory.

## Data and limitations

The [initial writer](../core/src/store/initial-course.ts) uses a temporary file and a hard link on the same filesystem. Use a directory that supports hard links. Once the file exists the app cannot publish a second version. A process crash may leave a private temporary file. If the connection drops while saving, check status before retrying.

The course file includes extracted quotations, paper parts and local evidence under `extraction`, including the syllabus, merge records and validation log. Keep the whole file private. The normal development reader exposes the map, optional introduction, learner and queue. A later whole-record rewrite through the legacy store would discard the extra evidence. Preserve the original file for [SQLite map storage](https://github.com/Mosaic-Labs-Dev/vanilla/issues/148). The upload never modifies the SQLite learner.

This is a local playtest for small trusted courses. Files are buffered in memory. Archive processing has [memory bounds](../../docs/parameters.md#c99). There is no application spend limit, general upload quota or guarantee of model accuracy. An interrupted import can reuse checked extraction steps when resubmitted with unchanged inputs. The model calls for one upload run in sequence. Use one upload at a time. The web route checks browser origin, with no authentication for other local programs. Keep the server on a trusted device. The [shared confirmation screen](https://github.com/Mosaic-Labs-Dev/vanilla/issues/121) will cover reserving papers. This action does not present paper questions for practice.

## Offline checks

Run `npm test -- packages/core/test/extract.test.ts packages/web/test/upload.test.ts packages/web/test/main.test.ts packages/web/test/llm-anthropic.test.ts` from the repository root. The [synthetic course](../core/test/fixtures/geometry/README.md) supplies model replies and page text. The original HTTP tests replace PDF decoding. The [archive tests](test/archive.test.ts) decode generated PDFs. The [visual input tests](test/pdf-vision.test.ts) use a local provider substitute. The Anthropic adapter uses [streaming for long requests](https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/typescript#long-requests). Its tests run the installed SDK against a simulated event stream. These checks need no key, model download or real study material. See [proposed ADR-0085](../../docs/decisions/0085-initial-upload.md) and [#271](https://github.com/Mosaic-Labs-Dev/vanilla/issues/271) for the scope and reversal plan.
