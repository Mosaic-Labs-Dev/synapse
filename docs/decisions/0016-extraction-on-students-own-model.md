# ADR-0016: Extraction runs on the student's own model, never at our cost

- **Status:** Accepted (partly superseded by [ADR-0063](0063-official-hosted-server-funding.md))
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** [ADR-0063](0063-official-hosted-server-funding.md), in part: on the official hosted server we may pay for some LLM work, up to a per-user cap
- **Parameters:** None

## Context

Building the map ([ADR-0009](0009-map-prerequisite-web.md)) needs LLM calls for every upload. If we paid for them, cost would grow with every student and every lecture.

## Decision

We never pay for LLM work.

- **In chat (the MCP app inside Claude or ChatGPT):** the student's own model does the extraction, on their existing plan.
- **In the standalone app:** the student's own API key pays.

## Alternatives considered

- **We pay and charge a subscription:** a running cost before we have users, and a reason to limit uploads.
- **Run our own open model for extraction:** cheaper per call, but weaker at extraction and still a server bill.

## Consequences

- The server holds the map and the student model, but the reasoning happens in the student's chat. Tools must give the chat model everything it needs in each call.
- Extraction quality depends on which model the student uses, so code validation ([ADR-0009](0009-map-prerequisite-web.md)) matters more.
- Embeddings are not exposed by chat plans, so we run a small embedding model ourselves ([ADR-0026](0026-embeddings-shortlist-then-llm-judge.md)). That is a small server cost, not an LLM bill.

## Sources

- Team judgement, no source.
