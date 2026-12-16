# Build a course from your files

Use [the desktop or browser launcher](COURSE.md#use-your-own-course) with a fresh data folder. Keep the original application and course ZIPs separate.

1. Drop PDFs, UTF-8 text or a ZIP, or choose a folder. An unencrypted ZIP32 archive can contain folders and stored or deflated entries. Nested archives and other formats are skipped. Duplicate basenames get numbered suffixes. Open the file count to check a large batch.
2. Remove private and reserved material before choosing **Next**. That sends names and text to your configured model and starts study. The tutor uses your optional introduction, course excerpts, answers, requests, progress and relevant recent activities. The optional scan setting sends **every selected PDF** to OpenAI before classification. Without it, the reader uses selectable text. Review diagrams and formulae carefully.
3. Processing continues behind a short guide to the corner logo and sound. Try a request, press Enter to queue it, or press Escape to dismiss the guide. The progress line follows the real work. The overview uses eligible lecture and syllabus headings. It makes no separate request.
4. A clean import starts your first lesson. **Upload details** shows gaps and skipped files when present. An unfinished request or a warning leaves **Next** available. There is no file-type editor. The app never replaces an existing course. Adding lectures to a saved course is tracked in [#140](https://github.com/Mosaic-Labs-Dev/vanilla/issues/140).

## How files are used

- Lecture notes provide grounded ideas and can identify explicit recall requirements. Numbered lectures run first. Ties and unnumbered files retain their upload order.
- Supervisions, tutorials and worksheets supply skills to practice. Mark schemes and examiner reports can supply reasoning and criteria for earning credit. Neither is counted as another exam paper or used to start a recall card. Bare answer lists may contain no transferable material.
- Past papers supply part tags and question form. Unknown years remain unset. With no unique syllabus the app infers topics from the material. No online syllabus search runs.
- Comparing two or more populated sources can download a [local model](../../docs/decisions/0073-local-embedding-model.md). If unavailable, Vanilla compares labels and asks the configured model to judge candidate matches. It may miss duplicates with different names.

## When processing pauses

Stay on the page. **Retry** keeps the files, scan permission and introduction. It can reuse finished extraction steps. Validated visual readings are held in memory for the current submission and matched by PDF contents. Restarting, submitting a fresh selection or disabling scan permission prevents reuse. Choose **Change files** to replace unreadable documents or enable visual reading. If the connection dropped while saving, reopen Vanilla first to check whether the course is available.

## Reviewing coverage

Open **Upload details** to see which pages had no matching study material. Check these against your notes. A cover or reading list can be harmless. A page of problems or a circuit diagram deserves a closer look. Even a match on every page can miss an idea on a page that covers several topics. Inspect the evidence under `extraction` in the private `dev.json` for [re-extraction](../../docs/decisions/0050-extraction-pipeline.md).

- `unverifiedPages` lists readable pages in lectures, supervisions and mark schemes without a matched passage or visual description on any eligible extracted item. Page numbers start at the first page of the file. The check runs before merging and also on resumed uploads. Earlier courses without this field have unknown page coverage. Empty or unreadable PDF pages have a separate notice.
- `uncoveredSections` records each section without items, including its filename, title and pages.
- Each entry in `papers` keeps `unmapped` part IDs and `rejectedTags` for unknown items. A part with no valid primary item contributes no item shares. Other parts keep their shares.

An ungrounded quote, an invalid section reference, overlapping item IDs, duplicate part IDs in a paper or no grounded study items at all will stop publication. Check the files before retrying. To repeat an upload after publication, keep the original course intact and start in a fresh private directory.

## Data and limitations

The [initial writer](../core/src/store/initial-course.ts) uses a temporary file and a hard link on the same filesystem. Use a directory that supports hard links. Once the file exists the app cannot publish a second version. A process crash may leave a private temporary file. If the connection drops while saving, check status before retrying.

The course file includes extracted quotations, paper parts and local evidence under `extraction`, including the syllabus, merge records and validation log. Keep the whole file private. The normal development reader exposes the map, optional introduction, learner and queue. A later whole-record rewrite through the legacy store would discard the extra evidence. Preserve the original file for [SQLite map storage](https://github.com/Mosaic-Labs-Dev/vanilla/issues/148). The upload never modifies the SQLite learner.

This is a local playtest for small trusted courses. Files are buffered in memory. Archive processing has [memory bounds](../../docs/parameters.md#c99). There is no general upload quota or guarantee of model accuracy. An interrupted import can reuse checked extraction steps when resubmitted with unchanged inputs. The model calls for one upload run in sequence. Use one upload at a time. The web route checks browser origin, with no authentication for other local programs. Keep the server on a trusted device. Keep reserved papers out of the selected material.

## Offline checks

Run `npm test -- packages/core/test/extract.test.ts packages/web/test/upload.test.ts packages/web/test/main.test.ts packages/web/test/llm-anthropic.test.ts` from the repository root. The [synthetic course](../core/test/fixtures/geometry/README.md) supplies model replies and page text. The original HTTP tests replace PDF decoding. The [archive tests](test/archive.test.ts) decode generated PDFs. The [visual input tests](test/pdf-vision.test.ts) use a local provider substitute. The Anthropic adapter uses [streaming for long requests](https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/typescript#long-requests). Its tests run the installed SDK against a simulated event stream. These checks need no key, model download or real study material. See [automatic import and recovery](../../docs/decisions/0140-automatic-materials.md), [proposed ADR-0085](../../docs/decisions/0085-initial-upload.md) and [#271](https://github.com/Mosaic-Labs-Dev/vanilla/issues/271) for the scope and reversal plan.
