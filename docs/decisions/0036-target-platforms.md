# ADR-0036: Target Claude and ChatGPT; Gemini only through the standalone app

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

The MCP app ([ADR-0007](0007-remote-mcp-server-with-local-option.md)) runs inside chat clients that support MCP apps, and LLM work runs on the student's own model ([ADR-0016](0016-extraction-on-students-own-model.md)). We need to say which clients we build for.

## Decision

- The MCP app targets **Claude** and **ChatGPT**.
- **Gemini is out for the chat route.** It is supported only through the **standalone app with the user's own API key**.
- **Re-check Gemini's MCP support** later, closer to launch.
- **ChatGPT compatibility** of the runtime model ([ADR-0037](0037-runtime-model-bursts.md)) **needs testing**; it is not assumed.

## Alternatives considered

- **Claude only:** simpler to test, but leaves out many students.
- **Include Gemini's chat app now:** no MCP app support that we know of (**unverified**, to re-check).

## Consequences

- Every feature must be tested in both Claude and ChatGPT.

## Sources

- Model Context Protocol specification: https://modelcontextprotocol.io/specification
- MCP Apps extension: https://github.com/modelcontextprotocol/ext-apps
- OpenAI Apps SDK (ChatGPT's MCP-based apps): https://developers.openai.com/apps-sdk
