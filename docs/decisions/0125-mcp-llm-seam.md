# ADR-0125: Split LLM steps into prompt and parse so the MCP app never awaits the model

- **Status:** Proposed (pending human review; not to be accepted before #352 and #355 report)
- **Date:** 2026-12-16
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

Core reaches a language model through one awaited call, `LlmClient.complete(request): Promise<LlmResponse>` (`packages/core/src/llm/llm.ts`), and every LLM step awaits it, mostly through `completeJson`: extraction (`classify`, `syllabus`, `emergent-syllabus`, `lecture-items`, `links`, `merge`, `past-papers`), free-text marking (`marking/free-text.ts`) and question and lesson generation (`questions/short-answer.ts`, `questions/text-lesson.ts`, which makes a lesson call and then a check call). [ADR-0049](0049-typescript-monorepo-shared-core.md) (Proposed) has the MCP app plug the student's model into `LlmClient`, and already notes that its adapter (#8) "may need a different shape, which could change this interface". [ADR-0064](0064-share-everything-thin-platform-adapters.md) (Accepted) keeps extraction in the shared core with the way the model is reached behind a core interface. [ADR-0016](0016-extraction-on-students-own-model.md) (Accepted) runs LLM work on the student's own model and says tools "must give the chat model everything it needs in each call".

In the MCP app the server can't rely on calling the student's model on demand. MCP sampling is deprecated in the 2026-07-28 specification (SEP-2577), still functional during a deprecation window of at least twelve months. Claude's connector documentation lists it as not supported yet, but that page covers remote connectors; whether Claude Desktop, Claude Code or ChatGPT support sampling for a local or self-hosted server ([ADR-0068](0068-local-and-self-hosted-only-for-now.md), [ADR-0036](0036-target-platforms.md)) is **unverified** and part of #352. In the burst runtime of [ADR-0037](0037-runtime-model-bursts.md) (Proposed), the model runs only when the chat wakes it and returns work by calling the server's tools, and nothing in the protocol ties such a call to a pending promise on the server. #8 asks for an `LlmClient` for the MCP app; #354 asks whether that interface fits at all. The red-team review on #354 checked these claims against the code and the specification.

## Decision

We will (proposed) split each LLM step in core into two pure functions, one that builds the request and one that parses and validates the reply, plus a small step state that says what to send next. Core keeps `LlmClient` as the way the standalone app joins the two halves, so its behaviour is unchanged.

In the MCP app, the adapter does not implement `LlmClient`. A tool returns the built request to the chat model, the model sends its reply back through a tool, and core parses it and returns the next request or the result. The server holds no pending promise and needs no wait limit.

The step state (which step comes next, and anything carried between rounds, such as the merge pool) is kept **in the local SQLite store**, and the tool hands the model only a short server-minted handle to it. The state is not carried in the exchange itself, for two reasons:

- The specification's Multi Round-Trip Requests pattern has *client software* echo `requestState` exactly, and still requires the server to treat it as attacker-controlled and protect its integrity (HMAC or AEAD) when it affects logic. Here the *model* would retype the state into a tool call, which gives neither an exact echo nor integrity. A handle the server looks up and validates avoids both problems.
- State such as the merge pool can be large, and carrying it would add to the payloads that #355 measures.

Resume after a server restart therefore depends on that state being durable in SQLite, not on the exchange. A handle that is lost, expired or belongs to another learner is rejected and the step starts again.

Still open, and the reason this stays Proposed:

- Whether every target client can carry the round trip at all, and whether a client with no MCP Apps view can wake the model: #352.
- Whether core's payloads fit, and how many round trips one upload takes: #355. Three payloads differ and are limited differently: the **prompt** goes to the model as tool output; the **reply** comes back as tool-call arguments, written by the model; the **continuation** is the handle (small under this proposal, large if state were carried instead). #355 should also check resume after a server restart mid-upload. If core's current prompts or replies don't fit, options 1 and 2 need smaller steps; option 3 could still work with different prompts and contracts, at the cost of moving them into the adapter against ADR-0064.

No code is changed by this ADR. #8 stays blocked until a person accepts an option.

## Alternatives considered

- **Pending-request client (option 1 in #354):** the MCP `LlmClient` stores each request, triggers a wake, and resolves when the model submits the result with the request ID. Core stays unchanged, but every `complete()` becomes a chat turn; `proposeLinks` sends one request per lecture in parallel, so several would be pending at once; the pending promise, and any state core holds in memory between calls, is lost if the local server restarts between turns; and it needs a wait limit that has no evidence behind it. Not picked for those costs; it remains the cheapest fallback if #355 shows uploads need only a few round trips.
- **No `LlmClient` in the MCP app (option 3):** the chat model does LLM work only through tool contracts, as `packages/mcp/src/tutor-tools.ts` does for questions today. Simplest, but each step's prompt and validation would move into the MCP adapter, against ADR-0064.
- **The server calls a provider API with a key:** the specification's own advice in place of sampling. Ruled out by ADR-0016, which keeps chat users on their existing plan.

## Consequences

- Easier: core never awaits the model in the MCP app, so there is no wait limit; step state survives a server restart because it is in SQLite; the same build and parse functions are tested once for both apps.
- Harder: every LLM step listed in the context (seven extraction steps, free-text marking, short-answer questions, and the lesson and check calls of text lessons) must be refactored. Step state needs a table, a handle per learner and an expiry, which are new decisions with values to be sourced. `completeJson`'s retry, the parallel per-lecture calls in `proposeLinks` and the sequential merge batches that carry a pool between them each become several prompt and parse rounds with state carried between chat turns. Syllabus search ([ADR-0102](0102-syllabus-search.md), Proposed) also keeps state in memory between student turns, in the `answer("confirm" | "reject")` and `resume("retry" | "skip")` closures of `findSyllabusOnline` (`packages/core/src/extraction/syllabus.ts`): the snapshotted search results, the position in them, whether any candidate was rejected or a failed page skipped, and a pending confirm, retry or skip choice. Under this proposal all of that becomes step state in SQLite too. Its page-read failure path also changes: today `SyllabusPageReadError` wraps an error thrown by `LlmClient.complete`, and in the MCP app there is no such call to throw. The reply tool would need a way for the model to report that it could not read the page, which core turns into the same retry or skip choice; a model that never replies leaves the handle pending until it expires. Both are part of the refactoring, not settled here.
- Risk: payload limits. Prompts are tool **output**, which Claude Code warns about at 10,000 tokens and caps at 25,000 by default. Replies are tool-call **arguments**; that limit doesn't cover them, and no source here gives one, while `proposeLinks` allows the model up to 64,000 tokens of reply. Both are measured in #355, not assumed.
- Rollback: delete this file and its row in `README.md`; nothing else depends on it.

## Sources

- Model Context Protocol, specification 2026-07-28, changelog (SEP-2577 deprecation of sampling; SEP-2596 deprecation window): https://modelcontextprotocol.io/specification/2026-07-28/changelog
- Model Context Protocol, Multi Round-Trip Requests (client echoes `requestState` exactly; server treats it as attacker-controlled and protects its integrity when it affects logic): https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr.md. The SEP-2322 proposal text itself was not read (**unverified**).
- MCP specification 2026-07-28 changelog also says servers needing cross-call state use "explicit, server-minted handles passed as ordinary tool arguments" (SEP-2567), the same changelog link above.
- Claude connector documentation, unsupported MCP features: https://claude.com/docs/connectors/building
- Claude Code MCP documentation, tool output limits: https://code.claude.com/docs/en/mcp
- The three options and their costs: the #354 decision review and its red-team table. Choosing option 2 over option 1 is team judgement, no source, until #352 and #355 report.
