# ADR-0064: The standalone app and the MCP app share everything except thin platform adapters

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

Synapse now has two main ways for a student to use it: a standalone desktop app with its own tutor screens and the student's own API key, and an MCP app inside Claude and ChatGPT ([ADR-0062](0062-local-by-default-hosted-option.md)). Their tutor screens overlap heavily. [ADR-0049](0049-typescript-monorepo-shared-core.md) (Proposed) already puts the learning logic in one shared core. This record makes sharing a standing rule for everything, including the UI.

## Decision

From now on, everything is planned and built so that **building one app makes the other cheap**:

- **One shared core** holds everything that isn't platform-specific: the student model, the selector, extraction, the learner record and the storage interface.
- **One shared UI component library** holds the question and teaching screens. The MCP app widget and the standalone app both use it.
- **Each platform is a thin adapter.** The MCP app adds the MCP tools and the batch-and-wake cycle ([ADR-0037](0037-runtime-model-bursts.md)). The standalone app adds a window shell, its own loop that calls the model with the student's key, and settings. Neither adds learning logic or its own copy of a screen.
- **Rule for contributors:** a feature built for one app goes in the shared core or the shared UI, unless it is genuinely about one platform. If it can't be shared, the PR says why.

## Alternatives considered

- **Build each app separately:** each can fit its platform exactly, but every feature is built twice and the two drift apart.
- **Share the core only, with separate UIs:** less up-front design, but the screens are most of the visible work and overlap almost completely.

## Consequences

- The UI components must work in both an MCP Apps widget (an iframe in the chat) and a desktop window, so they can't depend on either host.
- Platform differences, such as how the model is reached ([ADR-0049](0049-typescript-monorepo-shared-core.md)'s `LlmClient`) and how storage works, must sit behind interfaces in the core.
- Reviewers should ask of each PR: "would the other app have to build this again?"

## Sources

- Team judgement, no source.
- MCP Apps extension (widgets run as HTML in the chat): https://github.com/modelcontextprotocol/ext-apps
