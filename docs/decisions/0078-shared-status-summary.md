# ADR-0078: Start the shared UI package with a text summary

- **Status:** Proposed (pending human review) in [#219](https://github.com/Mosaic-Labs-Dev/vanilla/issues/219)
- **Date:** 2026-12-16
- **Deciders:** Pending review
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

[ADR-0064](0064-share-everything-thin-platform-adapters.md) calls for shared presentation across hosts. Both current adapters report the same diagnostic counts. The [web page](https://github.com/Mosaic-Labs-Dev/vanilla/blob/7b2efad/packages/web/public/index.html) displays JSON. The [MCP tools](https://github.com/Mosaic-Labs-Dev/vanilla/blob/7b2efad/packages/mcp/test/server.test.ts) have no screen yet.

## Decision

For [#179](https://github.com/Mosaic-Labs-Dev/vanilla/issues/179), we will start with a pure TypeScript component that turns four counts into readable text. Each adapter loads its own data. The web page renders the summary in HTML and keeps the raw diagnostics under a disclosure. MCP keeps the existing structured result and its serialized text first, then adds a text block for the summary.

## Alternatives considered

- **Browser-only sample.** A browser component would need a widget to be useful in MCP. The [widget](https://github.com/Mosaic-Labs-Dev/vanilla/issues/129) depends on the question screen and tutor loop.
- **Choose a UI framework now.** That would commit the [shared screens](https://github.com/Mosaic-Labs-Dev/vanilla/issues/86) to a rendering stack before we can test it in both hosts. The small sample needs no dependencies.

## Consequences

The summary works without a browser or host SDK. Rendering the page on the server moves the status lookup into the initial request. MCP repeats the counts in two text formats. How each chat client presents the extra block is **unverified**. The framework, [visual tokens](https://github.com/Mosaic-Labs-Dev/vanilla/issues/116) and [desktop shell](https://github.com/Mosaic-Labs-Dev/vanilla/issues/125) remain open.

## Sources

- [MCP specification, Tools, structured content (2025-06-18)](https://modelcontextprotocol.io/specification/2025-06-18/server/tools#structured-content) recommends including serialized JSON in a text block for older clients.
- Using a text summary as the first component is a design judgement. [#219](https://github.com/Mosaic-Labs-Dev/vanilla/issues/219) records the alternatives and rollback steps.
