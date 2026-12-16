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

## Standalone expression input

Load `@synapse/ui/expression` only on the browser screen that needs it.
Serve the files in MathLive's `fonts/` at the same origin's `/fonts/`.
The field uses that directory and disables sounds for all MathLive instances on the page.

```ts
import { createExpressionInput } from "@synapse/ui/expression";

const { field, read } = createExpressionInput("Your answer");
form.append(field);
// On submit, call read() and let the student edit again if it throws.
```

A successful read returns the field's current LaTeX and raw MathJSON.
Use `parseExpressionAnswer` from `@synapse/core/expression` for literal chat LaTeX.
Write percentages as `50\%` and decimals as `1.5`. The parser rejects unescaped
`%` and common braced decimal commas such as `1{,}5` and `1\relax{,}5`.
These checks do not cover arbitrary TeX macros.
Keep the original message if conversion fails. The input accepts no marking key.
See [proposed ADR-0107](../../docs/decisions/0107-expression-input.md).

The Node tests cover conversion and field errors. To test the custom element and
keyboard in Chromium, run this local smoke test from the repository root after
`npm ci` (esbuild comes with the development tools).

```sh
site=$(mktemp -d)
ln -s "$PWD/node_modules/mathlive/fonts" "$site/fonts"
node_modules/.bin/esbuild packages/ui/test/expression.browser.mjs --bundle --conditions=development --platform=browser --format=esm --outfile="$site/field.js"
printf '%s\n' '<script type="module" src="/field.js"></script>' > "$site/index.html"
python3 -m http.server --bind 127.0.0.1 --directory "$site"
```

Open the local page. Expect “Passed” after the label, fraction, placeholder and edit
checks. Select all inside the field and type `6/`. Expect “Incomplete”. Type `4`.
The result must contain `["Divide",6,4]`. The smoke page shows the current value
for inspection. In an app, convert on submission.

## Build and test

Run `npm ci` at the repository root to link the workspace. Run `npm run build -w @synapse/ui`
to compile the package and `npm test -- packages/ui/test` to test it.
