# ADR-0037: Runtime model: the app runs continuously, the AI works in bursts

- **Status:** Proposed (untested)
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C27](../parameters.md#c27), [C28](../parameters.md#c28)

## Context

The student's own AI does the LLM work ([ADR-0016](0016-extraction-on-students-own-model.md)), but the AI only acts in turns of the chat. Students should never wait, and should never have to bounce between the app and the chat.

## Decision (proposed, untested)

- **The MCP app stays live** in the chat, ideally full screen, and **talks to our server directly**. It fetches each question and saves each answer there.
- **The AI works in bursts.** It writes a batch of questions to the server, shows the app, and goes idle.
- **When the batch runs low** ([C27](../parameters.md#c27)), the app sends a message into the chat that wakes the AI. The AI writes the next batch ([C28](../parameters.md#c28)) to the server while the student keeps answering. The app picks it up from the server.

**Work that needs no AI** (runs on the server or in the app): multiple-choice marking, IRT and FSRS updates, selection, video playback.

**Work that needs AI** (runs on the student's model): writing questions, marking free text, writing video scripts.

**Rendering:** HTML and JavaScript visuals render in the app; Manim videos render on our server ([ADR-0032](0032-heavy-formats-prepared-ahead.md)).

## Alternatives considered

- **AI involved in every question:** slow, and uses the student's plan on every answer.
- **Our own LLM generates in the background:** breaks [ADR-0016](0016-extraction-on-students-own-model.md).
- **MCP sampling** (the server asks the client's model directly): would avoid the wake message, but client support is unknown.

## Consequences

The design depends on client behaviour we haven't tested. **Open tests, to run early:**
- Are the wake messages and the AI's reply visible in the chat behind the app?
- Does each AI turn create a duplicate copy of the app?
- Does full screen persist across the AI's turns?
- Is MCP sampling supported?
- Does all of this behave the same in ChatGPT ([ADR-0036](0036-target-platforms.md))?

## Sources

- MCP sampling: https://modelcontextprotocol.io/specification/2025-06-18/client/sampling
- MCP Apps extension: https://github.com/modelcontextprotocol/ext-apps
- OpenAI Apps SDK: https://developers.openai.com/apps-sdk
- The design itself: team judgement, untested.
