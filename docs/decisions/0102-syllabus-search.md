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

[Core](../../packages/core/src/extraction/syllabus.ts) reads pages in order with the existing syllabus prompt and schema. It presents one candidate at a time. Show the requested details alongside the URL, page title, extracted course title and academic year. Leave an unstated year unknown. Only explicit confirmation releases the syllabus with its source URL. Rejection advances to the next valid candidate. If none qualify or all are rejected, the caller can [infer a syllabus](../../packages/core/src/extraction/emergent-syllabus.ts) as in [extraction step 1](0050-extraction-pipeline.md#step-1-the-syllabus). Search and model service failures propagate to the caller.

## Alternatives considered

- Adding tools to `LlmClient` would couple its callers to search support for this single task.
- Fetching pages in core would require choosing a provider and handling network access there. A separate interface keeps that choice with each platform.

## Consequences

Adapters must supply search results and hold the pending candidate while the student decides. Only the display fields need to cross a UI boundary. Treat them as untrusted text. A valid response shape cannot prove that the page is official or the extraction is accurate. The student must check the source and course details. Live search quality and resistance to misleading page instructions are **unverified**.

## Sources

- [Issue #33 and its review](https://github.com/Mosaic-Labs-Dev/vanilla/issues/33) specify the confirmation and fallback behaviour.
- [Offline tests](../../packages/core/test/syllabus.test.ts) exercise core with scripted responses.
- The choice of interface is a design judgement under [review in #356](https://github.com/Mosaic-Labs-Dev/vanilla/issues/356).
