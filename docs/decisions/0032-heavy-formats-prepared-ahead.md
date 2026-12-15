# ADR-0032: Heavy formats are prepared in the background, ahead of time

- **Status:** Accepted
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [C26](../parameters.md#c26)

## Context

Rich formats ([ADR-0031](0031-rich-formats.md)) such as rendered video take time to produce. Students should never wait, and we don't pay for LLM work ([ADR-0016](0016-extraction-on-students-own-model.md)).

## Decision

- Heavy content is **scheduled ahead**, far enough in advance that it is ready when the selector wants it ([C26](../parameters.md#c26)).
- It is **prepared in the background**. Until it is ready, the student gets other questions.
- The **student's model writes the script** in chat (for example Manim code), and **our server renders it** asynchronously. Rendering costs CPU only, not LLM usage.

## Alternatives considered

- **Generate on demand:** the student waits.
- **We generate the scripts with our own LLM:** breaks [ADR-0016](0016-extraction-on-students-own-model.md).

## Consequences

- The server needs a render queue and storage for rendered media.
- Content can be prepared for an item that the plan later drops; some rendering is wasted.
- Whether ChatGPT's MCP app support can trigger this the same way as Claude's is **unverified**.

## Sources

- Team judgement, no source.
