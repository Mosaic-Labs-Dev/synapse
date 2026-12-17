# ADR-0049: One TypeScript core with a web front end and an MCP front end

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

Vanilla ships as an MCP app inside Claude and ChatGPT ([ADR-0007](0007-remote-mcp-server-with-local-option.md), [ADR-0036](0036-target-platforms.md)), but an MCP app is slow to develop against: every test needs a hosted server or tunnel and two hosts that behave differently, and the runtime model is untested ([ADR-0037](0037-runtime-model-bursts.md)). A plain web app is quicker to iterate on, but only if it runs the same learning logic. LLM work must always run on the student's own model or key ([ADR-0016](0016-extraction-on-students-own-model.md)). An earlier prototype was in JavaScript.

## Decision

We will build one shared core and two thin front ends, in TypeScript, as one repo.

- **`packages/core`** holds the map, the learner record, the question queue, the tunables and all the learning logic. It knows nothing about any front end.
- **Core reaches a language model only through one small interface** (`LlmClient`). The web app plugs in an API key; the MCP app plugs in the student's own model in the chat.
- **`packages/web`** is a minimal web app for development and playtesting.
- **`packages/mcp`** is the MCP server and its MCP Apps widget. It serves HTTP by default and stdio as the local option.
- **Tooling:** Node 24, npm workspaces, TypeScript, Vitest, ESLint and Prettier. CI runs lint, typecheck, test and build on every PR.
- **Tunables** live in `packages/core/tunables.yaml` ([ADR-0047](0047-tunables-file-and-mcp-tool.md)). A value the register marks TBD is `null`, and reading it throws instead of guessing. Ranges hold only bounds that follow from logic.
- **Per-student tunable overrides** follow the proposal in [ADR-0048](0048-tunables-guardrails.md), which is still Proposed: they live in the learner record, with a `learned` and a `manual` value kept apart, so a manual change never replaces a learned one. Manual wins, then learned, then the default.
- **Storage** is behind a `Store` interface. For now it keeps one JSON file per student, for local development; remote storage is a separate decision (#9).
- A Python service, if Manim rendering needs one ([ADR-0032](0032-heavy-formats-prepared-ahead.md)), will sit beside these packages and talk to them over HTTP.

## Alternatives considered

- **MCP app only:** what students will use, but the slowest loop to develop and playtest in, and if the host behaviour in ADR-0037 fails, nothing is left.
- **Web app only:** fastest to build, but gives up the cost argument for running inside the student's chat.
- **Python core:** good for numerical work and Manim, but the MCP SDK, MCP Apps and the widget are TypeScript-first, and the earlier prototype was JavaScript. Two languages in the core would split the team.
- **pnpm or Turborepo:** faster installs and builds, but one more tool for newcomers to install; npm workspaces is enough at this size.

## Consequences

- Most code goes in core and is shared, so the web app tests the same logic the MCP app will run.
- The `LlmClient` interface is request and response. The MCP app may only be able to reach the student's model in bursts (ADR-0037), so its adapter (#8) may need a different shape, which could change this interface.
- The JSON file store is not safe for many users at once; the remote server needs real storage (#9) and student identity (#12).
- Tunables and the register can drift apart until #11 adds a check.

## Sources

- Model Context Protocol TypeScript SDK: https://github.com/modelcontextprotocol/typescript-sdk
- MCP Apps extension: https://github.com/modelcontextprotocol/ext-apps
- Splitting into a shared core and two front ends: team judgement, no source.
