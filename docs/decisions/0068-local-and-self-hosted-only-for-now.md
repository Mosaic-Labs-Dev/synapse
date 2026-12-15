# ADR-0068: Local and self-hosted only for now; no official hosted server until there is demand

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** [ADR-0062](0062-local-by-default-hosted-option.md), in part (the official hosted server and the sync server are deferred); puts [ADR-0061](0061-student-sign-in.md) and [ADR-0063](0063-official-hosted-server-funding.md) on hold
- **Superseded by:** None
- **Parameters:** Puts [C53](../parameters.md#c53) to [C57](../parameters.md#c57) on hold

## Context

[ADR-0062](0062-local-by-default-hosted-option.md) set out five ways to run Synapse, including an official hosted MCP server for claude.ai and ChatGPT and an optional sync server, both with our own sign-in ([ADR-0061](0061-student-sign-in.md)) and a funding model ([ADR-0063](0063-official-hosted-server-funding.md)). Running those means holding student data, a privacy policy, sign-in and running costs. While Synapse is a new open-source tool, its users are likely to be people technical enough to follow a setup guide.

## Decision

**For now, Synapse runs locally or self-hosted only:**
- the standalone desktop app with the student's own API key;
- a local MCP server for Claude Desktop and Claude Code;
- a **self-hosted MCP server**, set up from the setup guide with a private access key, for anyone who wants it reachable from elsewhere.

**Deferred until Synapse is popular and there is demand:**
- the official hosted MCP server, and being listed as a connector in Claude or ChatGPT;
- the sync server;
- our own sign-in ([ADR-0061](0061-student-sign-in.md)), the funding model ([ADR-0063](0063-official-hosted-server-funding.md)), and the privacy work that comes with holding student data.

The records for these stay as the plan for later. This is an after-launch item, tracked in issue #50; when demand appears, revisit them with a new ADR.

## Alternatives considered

- **Build the official hosted server now ([ADR-0062](0062-local-by-default-hosted-option.md)):** reaches students on claude.ai and ChatGPT, but means sign-in, a privacy policy, storing student data and running costs before we know anyone needs it.

## Consequences

- We hold no student data, so the controller duties in [ADR-0006](0006-per-student-data-only.md) don't apply yet.
- Students who only use claude.ai on the web or mobile, or ChatGPT, can't use Synapse unless someone self-hosts it for them.
- The self-hosting guide becomes the main way to reach Synapse from those clients. ChatGPT's docs list only "no auth" and OAuth, so a key-protected self-hosted server may not work with ChatGPT ([ADR-0062](0062-local-by-default-hosted-option.md)).
- Code should still keep storage and identity behind interfaces ([ADR-0064](0064-share-everything-thin-platform-adapters.md)), so hosting can be added later without rework.

## Sources

- Team judgement, no source.
