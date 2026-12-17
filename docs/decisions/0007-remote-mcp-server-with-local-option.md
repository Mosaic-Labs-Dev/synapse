# ADR-0007: Remote MCP server with sync by default, local server as an option

- **Status:** Superseded by [ADR-0062](0062-local-by-default-hosted-option.md)
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** [ADR-0062](0062-local-by-default-hosted-option.md) (local by default; hosted only for clients that can't reach a local server)
- **Parameters:** None

## Context

Vanilla ships as an MCP server plus a widget that runs inside AI chat clients. Students study on several devices, and a spaced schedule only works if the student's record follows them. Some students, or their institutions, will want data kept on their own machine.

## Decision

- By default the MCP server is **remote**, and the student's map, model and schedule **sync across devices**.
- A setting lets the student **run the MCP server locally** in the desktop app instead, keeping data on their machine.

## Alternatives considered

- **Local only:** best for privacy, but no sync, and no access from web or mobile clients.
- **Remote only:** simplest to build, but leaves no option for students who don't want their data hosted.

## Consequences

- We store personal data on our servers, so the controller duties in [ADR-0006](0006-per-student-data-only.md) apply, and we need a privacy policy, security and a deletion path.
- Two deployment targets to test. The tool interface must be the same in both.
- MCP supports both a local (stdio) transport and a remote (HTTP) transport, so this does not need two different protocols.

## Sources

- Model Context Protocol specification, transports: https://modelcontextprotocol.io/specification
- Storage and sync choice: team judgement, no source.
