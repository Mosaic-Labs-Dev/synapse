# ADR-0122: Split LLM steps into prompt and parse so the MCP app never awaits the model

- **Status:** Proposed (pending human review; not to be accepted before #352 and #355 report)
- **Date:** 2026-12-16
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

Core reaches a language model through one awaited call, `LlmClient.complete(request): Promise<LlmResponse>` (`packages/core/src/llm/llm.ts`), and the extraction steps await it through `completeJson`. [ADR-0064](0064-share-everything-thin-platform-adapters.md) (Accepted) keeps extraction in the shared core with the way the model is reached behind a core interface. [ADR-0016](0016-extraction-on-students-own-model.md) (Accepted) runs LLM work on the student's own model and says tools "must give the chat model everything it needs in each call".

In the MCP app the server can't call the student's model on demand. MCP sampling is deprecated in the 2026-07-28 specification (SEP-2577), still functional during a deprecation window of at least twelve months, and Claude's connector documentation lists it as not supported yet. In the burst runtime of [ADR-0037](0037-runtime-model-bursts.md) (Proposed), the model runs only when the chat wakes it and returns work by calling the server's tools, and nothing in the protocol ties such a call to a pending promise on the server. #8 asks for an `LlmClient` for the MCP app; #354 asks whether that interface fits at all. The red-team review on #354 checked these claims against the code and the specification.

## Decision

We will (proposed) split each LLM step in core into two pure functions, one that builds the request and one that parses and validates the reply, plus a small step state that says what to send next. Core keeps `LlmClient` as the way the standalone app joins the two halves, so its behaviour is unchanged.

In the MCP app, the adapter does not implement `LlmClient`. A tool returns the built request to the chat model, the model sends its reply back through a tool, and core parses it and returns the next request or the result. The step state travels with the exchange (for example as an opaque token the tool returns and the model echoes back), so the server holds no pending promise and needs no wait limit. This mirrors the `requestState` pattern of the specification's Multi Round-Trip Requests.

Still open, and the reason this stays Proposed:

- Whether every target client can carry the round trip at all, and whether a client with no MCP Apps view can wake the model: #352.
- Whether core's prompts and replies fit through tool payloads, and how many round trips one upload takes: #355. If they don't fit, every option here fails in the MCP app, and extraction there needs another design.

No code is changed by this ADR. #8 stays blocked until a person accepts an option.

## Alternatives considered

- **Pending-request client (option 1 in #354):** the MCP `LlmClient` stores each request, triggers a wake, and resolves when the model submits the result with the request ID. Core stays unchanged, but every `complete()` becomes a chat turn; `proposeLinks` sends one request per lecture in parallel, so several would be pending at once; the pending promise is lost if the local server restarts between turns; and it needs a wait limit that has no evidence behind it. Not picked for those costs; it remains the cheapest fallback if #355 shows uploads need only a few round trips.
- **No `LlmClient` in the MCP app (option 3):** the chat model does LLM work only through tool contracts, as `packages/mcp/src/tutor-tools.ts` does for questions today. Simplest, but each step's prompt and validation would move into the MCP adapter, against ADR-0064.
- **The server calls a provider API with a key:** the specification's own advice in place of sampling. Ruled out by ADR-0016, which keeps chat users on their existing plan.

## Consequences

- Easier: core never awaits the model in the MCP app, so there is no wait limit and no state lost when the server restarts; the same build and parse functions are tested once for both apps.
- Harder: the extraction steps that call `completeJson` today (syllabus, links, emergent syllabus, past papers, merge, lecture items) must each be refactored. `completeJson`'s retry, the parallel per-lecture calls in `proposeLinks` and the sequential merge batches that carry a pool between them each become several prompt and parse rounds with state carried between chat turns.
- Risk: tool output limits. Claude Code warns at 10,000 tokens of tool output and caps it at 25,000 by default, while `proposeLinks` allows replies of up to 64,000 tokens. This is measured in #355, not assumed.
- Rollback: delete this file and its row in `README.md`; nothing else depends on it.

## Sources

- Model Context Protocol, specification 2026-07-28, changelog (SEP-2577 deprecation of sampling; SEP-2596 deprecation window): https://modelcontextprotocol.io/specification/2026-07-28/changelog
- Model Context Protocol, Multi Round-Trip Requests: https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr.md. The SEP-2322 proposal text itself was not read (**unverified**).
- Claude connector documentation, unsupported MCP features: https://claude.com/docs/connectors/building
- Claude Code MCP documentation, tool output limits: https://code.claude.com/docs/en/mcp
- The three options and their costs: the #354 decision review and its red-team table. Choosing option 2 over option 1 is team judgement, no source, until #352 and #355 report.
