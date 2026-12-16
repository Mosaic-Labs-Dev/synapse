# ADR-0102: Let the platform supply syllabus search results

- **Status:** Proposed (pending human review)
- **Date:** 2026-12-16
- **Deciders:** Pending [#356](https://github.com/Mosaic-Labs-Dev/vanilla/issues/356)
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

[ADR-0023](0023-find-missing-syllabus-online.md) requires the student to confirm a missing syllabus found online. The [model interface](../../packages/core/src/llm/llm.ts) accepts messages and a token limit. It has no search capability. [ADR-0064](0064-share-everything-thin-platform-adapters.md) keeps platform differences behind interfaces in core.

## Decision

We will ask the platform to supply a `SyllabusSearch` that looks for official course pages using the university, course, paper and year. It returns the URL, title and text of each candidate in search order. The choice of provider remains open.

[Core](../../packages/core/src/extraction/syllabus.ts) reads pages in order. For online pages it extends the upload prompt and schema to ask for the university and paper. Present one candidate at a time. Label the student's requested details separately from the page title, canonical HTTP(S) URL and the model's reading of the university, course title, paper and academic year. Show unknowns as such. Never fill a gap from the request. Only explicit confirmation releases the syllabus with that URL. Rejection retires that offer and advances to the next valid candidate.

### Failed pages

Skip invalid pages, replies that still fail [JSON validation after correction](../../packages/core/src/llm/json.ts) and duplicate topic IDs. A refusal returned as plain text goes through that same validation. A search error propagates. If `LlmClient.complete` throws, pause and raise `SyllabusPageReadError` with the URL and the original cause. The model interface cannot distinguish a page refusal from a transport, authentication or billing failure. Stop on service problems or uncertainty. Core never automatically retries or skips a failed client call.

For a page-specific failure, the caller may explicitly choose `resume("retry")` to read the same saved page again or `resume("skip")` to continue. Each failure allows a single action. A further failure gives a fresh choice. A rejected candidate stays closed throughout. When the search is exhausted, `not-found` distinguishes empty results, invalid pages, rejected offers and explicitly skipped failures. The caller can then [infer a syllabus](../../packages/core/src/extraction/emergent-syllabus.ts) as in [extraction step 1](0050-extraction-pipeline.md#step-1-the-syllabus).

## Alternatives considered

- Adding tools to `LlmClient` would couple its callers to search support for this single task.
- Fetching pages in core would require choosing a provider and handling network access there. A separate interface keeps that choice with each platform.

## Consequences

Explain the data flow to the student **before searching**. The platform's search provider gets the university, course, paper and year. The [student's model](0016-extraction-on-students-own-model.md) gets the title and text of each page attempted, including pages the student later rejects. Core adds neither the search query nor the URL to the model prompt. Either may already appear in the text. A correction sends the previous reply back to the model. Retrying a page or advancing to another can incur further charges. This interface adds no [project server](0068-local-and-self-hosted-only-for-now.md).

Adapters hold pending candidates and failures locally. Keep provider errors private and send only display fields to the UI as untrusted text. Show the [serialized URL](https://nodejs.org/api/url.html#urlhref) with the ASCII host, including any Punycode labels. Neither the URL nor the extracted fields prove the page is official. The student must check the source and course details. Live search quality and resistance to misleading page instructions are **unverified**.

## Sources

- [Issue #33 and its review](https://github.com/Mosaic-Labs-Dev/vanilla/issues/33) specify the confirmation and fallback behaviour.
- [Review of #393](https://github.com/Mosaic-Labs-Dev/vanilla/pull/393#pullrequestreview-6365730278) identified lookalike hosts, missing comparison fields and failures after rejection.
- [Offline tests](../../packages/core/test/syllabus.test.ts) exercise core with scripted responses.
- The choice of interface is a design judgement under [review in #356](https://github.com/Mosaic-Labs-Dev/vanilla/issues/356).
