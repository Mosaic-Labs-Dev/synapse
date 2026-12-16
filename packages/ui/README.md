# @synapse/ui

Shared presentation for Vanilla, following [ADR-0064](../../docs/decisions/0064-share-everything-thin-platform-adapters.md).
The default entry point stays host-independent. Its `statusSummary` takes counts for
map items, links, queued questions and tunables. The development page and MCP status
tool show the same text.

## Empty, working and error states

`stateText` and `stateHtml` render the three shared states for both apps
([#182](https://github.com/Mosaic-Labs-Dev/vanilla/issues/182)):

- `{ kind: "empty" }`: no course yet, pointing to the upload.
- `{ kind: "working", step }`: work in progress, announced politely (`role="status"`, `aria-busy`).
- `{ kind: "error", reason, retry? }`: a fixed message per reason (`model`, `storage`, `files`,
  `connection`), announced at once (`role="alert"`). There is no field for a raw error, because
  provider and storage errors can echo request details such as the student's key. A retry button
  carries `data-action="retry"` for the host to handle.

Use the HTML only in element content. It has classes (`synapse-state`, `synapse-state-<kind>`,
`synapse-state-title`, `synapse-state-detail`) and no inline style, so it takes the host's tokens.
Nothing animates, so the states look the same with reduced motion.

## Maths

Import the renderer and its small [stylesheet](assets/maths.css) in the screen bundle.
Pass one expression without dollar signs or surrounding prose. Use the original
LaTeX (`mathField.value` for [#98](https://github.com/Mosaic-Labs-Dev/vanilla/issues/98)).
MathJSON belongs to marking. Keep the source for editing and text-only clients.

```ts
import { renderMaths } from "@synapse/ui/maths";
import "@synapse/ui/maths.css";

const fraction = String.raw`\frac{1}{2}`;
const sentence = `Take ${renderMaths(fraction, "inline")} of the remaining distance.`;
const equation = renderMaths(fraction, "display");
```

Use the returned HTML **only in element content**. Insert the inline span in
prose and the display block between paragraphs. Escape variable prose separately.
The parser refuses commands requesting links, images or HTML attributes.
The MathLive shortcuts `\differentialD`, `\exponentialE` and `\imaginaryI`
produce upright letters. Malformed expressions and unsupported commands appear
as literal text. The same fallback preserves meaning for variants such as
`\mathbb{R}` and `\mathbf{x}`, enclosures such as `\cancel` and `\boxed`,
ruled arrays and `\rule` blanks that could otherwise disappear.
Keep the parser’s macro expansion guard. For long or complex material the host
still needs to manage rendering cost.

Native MathML uses the browser’s maths fonts and spacing. The stylesheet keeps
the host’s ink, scrolls wide display equations locally and aligns the two columns
of `\begin{aligned}x^2+2x+1&=(x+1)^2\\x&=1\end{aligned}`.
It needs no KaTeX stylesheet or web fonts. When distributing a browser bundle
include the [KaTeX MIT notice](https://github.com/KaTeX/KaTeX/blob/8000fbd4e29cca2c0cb1e88b745af3ed2f436b66/LICENSE).

For a visual check, place the sentence and equation above between paragraphs
using the light theme. Compare the text baseline on both sides, the centred
display fraction and the equals signs in the two-row example. Try with web
fonts blocked. The [offline check](https://github.com/Mosaic-Labs-Dev/vanilla/pull/421)
used the fraction returned by MathLive 0.111.4 in Chromium 156. This checks one
example, with other dialects and target screen readers still to verify.

From the repository root, generate the [browser regression check](test/maths-browser.mjs)
with `node --conditions=development packages/ui/test/maths-browser.mjs > /tmp/maths.html`.
Open the file offline in Chromium. It reports **PASS** after checking stacked
fractions, vertical overflow, both sides of the equality column, horizontal
scrolling and visible source fallbacks. See [proposed ADR-0104](../../docs/decisions/0104-shared-maths.md).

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
