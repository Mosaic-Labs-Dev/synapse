# ADR-0100: Share the light theme as a local stylesheet

- **Status:** Proposed (pending human review) in [#343](https://github.com/Mosaic-Labs-Dev/vanilla/issues/343)
- **Date:** 2026-12-16
- **Deciders:** Pending review
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [A18–A25](../parameters.md#a18)

## Context

[#116](https://github.com/Mosaic-Labs-Dev/vanilla/issues/116) asks both apps to use the [same visual language](../design/README.md) offline. [ADR-0064](0064-share-everything-thin-platform-adapters.md) places presentation in shared UI. The [MCP tools](../../packages/mcp/src/server.ts) still return text, as in [proposed ADR-0078](0078-shared-status-summary.md).

## Decision

We will define the light theme as [CSS custom properties](../../packages/ui/assets/tokens.css) in `@vanilla/ui`. Both Node adapters use its opt-in [inline helper](../../packages/ui/src/inline.ts) to embed the grain, local OpenType fonts and licence notices. Keep the main package entry point independent of Node. The web development app previews all tokens at `/design`. MCP exposes the stylesheet on request as a read-only resource at `vanilla://ui/tokens.css`. Tool responses stay unchanged.

Use Latin Modern Roman for headings, prompts, interface text and form controls. Provide upright, italic and bold faces with a common serif fallback. Use Latin Modern Mono with a monospace fallback for the web app’s [raw diagnostics and token names](../../packages/web/src/page-theme.ts) to keep columns aligned. Preserve native maths layout and glyph fallback. This follows the owner's request for LaTeX typography in [#592](https://github.com/Mosaic-Labs-Dev/vanilla/issues/592). Keep a solid paper colour. Test all three sampled inks at full opacity against plain paper and the darkest grain at the WCAG 2.2 AA normal-text threshold. The visual match is team judgement, **unverified**.

## Alternatives considered

- **Widget-only CSS.** This avoids advertising a resource, but leaves MCP integration untested until [#129](https://github.com/Mosaic-Labs-Dev/vanilla/issues/129).
- **Keep the original pair.** Bodoni Moda headings and DM Sans controls reduced the transfer size. Their change of typeface no longer fits the requested single-family treatment.
- **System fonts only.** Smaller, but the required bundled faces would be absent. Remote fonts add a network dependency contrary to [ADR-0068](0068-local-and-self-hosted-only-for-now.md).

## Consequences

Inlining increases transfer size. A host may block even embedded fonts. The MCP Apps restrictive default omits `font-src`, so it falls back to `default-src 'none'`. Use fallback faces for blocked fonts and missing glyphs. Display in Claude, ChatGPT and the [desktop prototype](0075-desktop-shell.md) is **unverified**. Prompt layout belongs to [#119](https://github.com/Mosaic-Labs-Dev/vanilla/issues/119). [#184](https://github.com/Mosaic-Labs-Dev/vanilla/issues/184) can override these same names for dark values, with a separate contrast check.

## Sources

- [Reproducible samples, contrast measurements and font provenance](../../packages/ui/assets/README.md), including the [GUST Font License](../../packages/ui/assets/latin-modern/GUST-FONT-LICENSE.TXT) and [original distribution](https://mirrors.ctan.org/fonts/lm.zip).
- W3C, [WCAG 2.2 SC 1.4.3](https://www.w3.org/TR/WCAG22/#contrast-minimum), [relative luminance](https://www.w3.org/TR/WCAG22/#dfn-relative-luminance), [contrast ratio](https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio) and [PNG palette](https://www.w3.org/TR/png-3/#11PLTE).
- Model Context Protocol, [Apps draft, restrictive default](https://github.com/modelcontextprotocol/ext-apps/blob/ceb8dba531b4b381f9167b850ee30c221c806e8f/specification/draft/apps.mdx#L281-L297). W3C, [CSP Level 3, directive fallback list](https://www.w3.org/TR/CSP3/#directive-fallback-list).
