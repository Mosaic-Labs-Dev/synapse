# ADR-0062: Run locally by default; a hosted server for clients that can't reach a local one

- **Status:** Accepted (partly superseded by [ADR-0068](0068-local-and-self-hosted-only-for-now.md))
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** [ADR-0007](0007-remote-mcp-server-with-local-option.md)
- **Superseded by:** [ADR-0068](0068-local-and-self-hosted-only-for-now.md), in part: the official hosted server and the sync server are deferred until there is demand
- **Parameters:** None

## Context

[ADR-0007](0007-remote-mcp-server-with-local-option.md) made a remote, hosted MCP server the default, with a local server as a setting. Synapse is open source, so most people who get it will download the repo, and a hosted default would make them depend on our servers and sign in to them. But not every client can reach a server on the student's own machine: claude.ai on the web and mobile connects to MCP servers from Anthropic's cloud, and ChatGPT needs a publicly reachable HTTPS server.

## Decision

Five ways to run Synapse. The first two are local, and local is the default: anyone who downloads Synapse gets one of them.

| Who | How it runs | Sign-in | Who pays |
|---|---|---|---|
| **Standalone desktop app** (local) | An **installable desktop app with its own tutor screens**, running fully locally with local storage. It calls the model directly with the **student's own API key** (bring your own key) | None | The student's own API key ([ADR-0016](0016-extraction-on-students-own-model.md)); nothing runs on our servers |
| **Claude Desktop or Claude Code** (local) | A **local MCP server**, added as a local connector, with local storage | None | AI usage is on the student's own plan; nothing runs on our servers |
| **Local users who want sync** (optional add-on to either local route) | Still local, plus a **lightweight sync server** that stores only learner records, so they follow the student across devices | Yes ([ADR-0061](0061-student-sign-in.md)) | Cheap to run because it stores records only; how it is paid for is not settled |
| **claude.ai web or mobile, and ChatGPT** | The **official hosted MCP server**, because these clients can't reach a server on the student's machine | Yes ([ADR-0061](0061-student-sign-in.md)) | Free in v1 with per-user cost caps; how it is funded after that is open ([ADR-0063](0063-official-hosted-server-funding.md), Proposed) |
| **Self-hosters** | Their own MCP server, using a setup guide | A simple **private access key**, not full sign-in | Themselves |

## Alternatives considered

- **Hosted by default, local as a setting ([ADR-0007](0007-remote-mcp-server-with-local-option.md)):** easiest for students who never touch the repo, but makes everyone depend on our servers and hold an account with us, even when their client could run Synapse locally.
- **Local only:** no accounts or hosting, but no web, mobile or ChatGPT, and no sync.
- **Sync through the official hosted server for desktop users too:** one server instead of two, but desktop users would send all their study traffic to us when they only need their records synced.

## Consequences

- Data from local users without sync, and from self-hosters, never reaches us. The controller duties in [ADR-0006](0006-per-student-data-only.md) apply to the official hosted server and the sync server.
- An access key sent in a request header works with Claude's custom connectors. ChatGPT's docs list only "no auth" and OAuth, so a key-protected self-hosted server may not work with ChatGPT; self-hosters who need ChatGPT may have to add OAuth. Check this when writing the guide.
- More targets to build and test: the standalone desktop app, the local MCP server, the official hosted server and the sync server. All of them share one core ([ADR-0049](0049-typescript-monorepo-shared-core.md)).
- The standalone desktop app is **new scope**, but smaller than a separate UI. Its question and teaching screens come from **one shared UI component library** that the MCP app widget also uses ([ADR-0064](0064-share-everything-thin-platform-adapters.md)). The standalone app adds only a shell, its own loop that calls the model, and settings. How it is packaged is not decided.
- A student who uses both a desktop client and claude.ai or ChatGPT needs their record in both places. Whether the sync server and the official hosted server share one store is not settled.

## Sources

- MCP, Connect to local MCP servers (local servers in desktop clients): https://modelcontextprotocol.io/docs/develop/connect-local-servers
- Claude Code, MCP: https://code.claude.com/docs/en/mcp
- Claude connectors, authentication (OAuth, a static credential in a header, or none): https://claude.com/docs/connectors/building/authentication
- OpenAI Apps SDK, Authentication (tools are `noauth` or `oauth2`): https://developers.openai.com/apps-sdk/build/auth
- RFC 6750, bearer tokens: https://datatracker.ietf.org/doc/html/rfc6750
- Claude custom connectors with remote MCP (claude.ai connects from Anthropic's cloud, so the server must be publicly reachable over HTTPS): https://claude.com/docs/connectors/custom/remote-mcp
- OpenAI Apps SDK, Deploy (a publicly reachable HTTPS endpoint): https://developers.openai.com/apps-sdk/deploy
- Choosing local as the default: team judgement, no source.
