# @synapse/ui

Shared presentation for Vanilla, following [ADR-0064](../../docs/decisions/0064-share-everything-thin-platform-adapters.md).
The default entry point stays host-independent. Its `statusSummary` takes counts for
map items, links, queued questions and tunables. The development page and MCP status
tool show the same text.

## Light theme

Run `npm run dev:web` and visit [the token preview](http://localhost:3000/design).
The [stylesheet](assets/tokens.css) defines seven custom properties. Import
`@synapse/ui/tokens.css` in a CSS build that packages relative assets. Use
`inlineTokenCss()` from `@synapse/ui/inline` in Node to get the same stylesheet
with font notices, local WOFF2 faces and paper grain embedded. This helper reads
only the package assets on first use. Restart the dev server after editing them.

```css
body {
  background: var(--paper) var(--grain);
  color: var(--ink);
  font-family: var(--font-interface);
}
h1 {
  font-family: var(--font-heading);
  font-weight: normal;
}
```

Use `<em>` within a heading for italic. Use `--ink-soft` or `--ink-muted` at full
opacity for lighter text. If images or fonts are blocked, the paper colour and
system font stacks remain. The [sampling and licence notes](assets/README.md)
cover the assets. The [dark theme](https://github.com/Mosaic-Labs-Dev/vanilla/issues/184)
can override the same property names, including the grain tile.

MCP clients can request `synapse://ui/tokens.css` through `resources/read`.
This static resource has no student data and no tool references. Rendering in
a [widget](https://github.com/Mosaic-Labs-Dev/vanilla/issues/129) and a
[desktop shell](https://github.com/Mosaic-Labs-Dev/vanilla/issues/87) remains open.
See [proposed ADR-0100](../../docs/decisions/0100-light-theme.md).

Run `npm ci` at the repository root to link the workspace. Run `npm run build -w @synapse/ui`
to compile the package and `npm test -- packages/ui/test` to test it.

## Optional ink transitions

Use `.synapse-motion-ink` on a control whose text changes colour and
`.synapse-motion-rule` for a border. Style the final hover and keyboard states
independently of motion. Keep the focus outline visible. Never wait for
`transitionend` before showing content, enabling an action or recording an answer.

Both helpers come with the theme, including the inline MCP stylesheet. Only an
explicit match for `prefers-reduced-motion: no-preference` enables transitions.
Other user preferences and unsupported media queries give the final state immediately.

On [the development preview](http://localhost:3000/design), tab to the Synapse
link. With reduced motion, the ink and rule should change immediately. With
no preference, pause the transition in browser developer tools. Enter must
still follow the link. Switch to reduced motion during the effect and check
that the final colours appear without an active animation. See
[proposed ADR-0108](../../docs/decisions/0108-ink-transitions.md).
