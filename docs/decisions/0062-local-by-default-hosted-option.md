# ADR-0062: Run locally by default; a hosted server for clients that can't reach a local one

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** [ADR-0007](0007-remote-mcp-server-with-local-option.md)
- **Superseded by:** None
- **Parameters:** None

## Context

[ADR-0007](0007-remote-mcp-server-with-local-option.md) made a remote, hosted MCP server the default, with a local server as a setting. Synapse is open source, so most people who get it will download the repo, and a hosted default would make them depend on our servers and sign in to them. But not every client can reach a server on the student's own machine: claude.ai on the web and mobile connects to MCP servers from Anthropic's cloud, and ChatGPT needs a publicly reachable HTTPS server.

## Decision

- **Default: local.** Anyone who downloads the repo runs Synapse locally: a local MCP server, local storage, and **no sign-in**. Desktop clients that can reach a local server, such as Claude Desktop and Claude Code, connect to it.
- **Option: hosted.** A hosted MCP server is offered for clients that **can't reach a local server**, such as claude.ai on the web or mobile, and ChatGPT. It syncs across devices.
- **Only the hosted option uses sign-in**, through our own account ([ADR-0061](0061-student-sign-in.md)).

## Alternatives considered

- **Hosted by default, local as a setting ([ADR-0007](0007-remote-mcp-server-with-local-option.md)):** easiest for students who never touch the repo, but makes everyone depend on our servers and hold an account with us, even when their client could run Synapse locally.
- **Local only:** no accounts or hosting, but no web, mobile or ChatGPT, and no sync.

## Consequences

- Local users' data never reaches us. The controller duties in [ADR-0006](0006-per-student-data-only.md) apply only to the hosted option.
- Two deployment targets to test, with the same tools in both (unchanged from ADR-0007).
- Local and hosted records are separate. Moving a record between them needs export and import.

## Sources

- MCP, Connect to local MCP servers (local servers in desktop clients): https://modelcontextprotocol.io/docs/develop/connect-local-servers
- Claude Code, MCP: https://code.claude.com/docs/en/mcp
- Claude custom connectors with remote MCP (claude.ai connects from Anthropic's cloud, so the server must be publicly reachable over HTTPS): https://claude.com/docs/connectors/custom/remote-mcp
- OpenAI Apps SDK, Deploy (a publicly reachable HTTPS endpoint): https://developers.openai.com/apps-sdk/deploy
- Choosing local as the default: team judgement, no source.
