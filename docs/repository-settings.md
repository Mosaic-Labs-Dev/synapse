# Repository settings

GitHub settings that live outside the code, for a maintainer to set by hand.
Agents and pull requests never change them; a change here is a proposal until a
maintainer applies it under **Settings** and **About** on the repository page.

## Description and topics

| Setting | Value | Status |
|---|---|---|
| Description | Vanilla: an open-source AI tutor for exam preparation. Runs locally as an MCP app in AI chat clients or as a standalone web app, on the student's own model. | Proposed ([#191](https://github.com/Mosaic-Labs-Dev/vanilla/issues/191)) |
| Topics | `ai-tutor`, `education`, `exam-preparation`, `item-response-theory`, `llm`, `mcp`, `model-context-protocol`, `spaced-repetition`, `typescript` | Already set; keep |

The description follows the [README](../README.md) summary and the local-only
scope in [ADR-0068](decisions/0068-local-and-self-hosted-only-for-now.md). It uses
"AI tutor for exam preparation", the wording under review in the
[name conflict check](https://github.com/Mosaic-Labs-Dev/vanilla/pull/512); update
it here if that review changes the wording or the name.

The README title and summary already say Vanilla. GitHub shows the README from
the default branch, so the new title appears there once `dev` is promoted to `main`.
