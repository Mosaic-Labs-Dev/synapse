# Bundled fonts

The fonts retain the SIL Open Font License 1.1, separate from the project's MIT licence.
Keep each family's copyright notice and licence with its files. The Latin WOFF2 files
are unmodified copies from Fontsource at
[`953d6d1`](https://github.com/fontsource/font-files/tree/953d6d1d0a83491da5448cab31e4a231aefa3000/fonts/google).

| Family | Files | Notice and licence |
|---|---|---|
| The Bodoni Moda Project Authors (2020), [Bodoni Moda](https://github.com/fontsource/font-files/tree/953d6d1d0a83491da5448cab31e4a231aefa3000/fonts/google/bodoni-moda) | `bodoni-moda-latin-400-normal.woff2`, `bodoni-moda-latin-400-italic.woff2` | [OFL](bodoni-moda/OFL.txt) |
| The DM Sans Project Authors (2014), [DM Sans](https://github.com/fontsource/font-files/tree/953d6d1d0a83491da5448cab31e4a231aefa3000/fonts/google/dm-sans) | `dm-sans-latin-400-normal.woff2` | [OFL](dm-sans/OFL.txt) |

For each family, compare the local files with the matching files under `files/`
in the linked revision, and `OFL.txt` with that directory's parent `LICENSE`.

## Paper and ink

[Parameters A18–A25](../../../docs/parameters.md#a18) record the samples.
The [welcome mockup](../../../docs/design/images/onboarding-welcome.jpg)
leaves an open patch between the logo and the heading. The tile is its centre
128 × 128 pixels in sRGB, with no resizing, recolouring or additional opacity.
The [logo](../../../docs/design/images/logo.jpg) supplies a solid drop and
two parts of the brush stroke. The sampling windows and font pairing reflect
team judgement about the [visual direction](../../../docs/design/README.md).
The visual match is **unverified** and open for [review](https://github.com/Mosaic-Labs-Dev/vanilla/issues/343).

Reproduce from the repository root with Node 24 and ImageMagick (tested with
7.1.1-43). Coordinates start at the top left, counting from zero. The middle
two bytes in each sorted channel agree in each sample. The check compares
decoded RGB bytes, so PNG compression and palette order do not matter.

```sh
node --input-type=module <<'JS'
import { execFileSync } from "node:child_process";
import { deepStrictEqual } from "node:assert";
const pixels = (file, ...args) => execFileSync("convert", [file, ...args, "-depth", "8", "rgb:-"]);
const sample = (file, area) => pixels("docs/design/images/" + file + ".jpg", "-crop", area, "+repage");
const paper = sample("onboarding-welcome", "128x128+861+458");
deepStrictEqual(pixels("packages/ui/assets/grain.png"), paper);
for (const rgb of [paper, ...["119+98", "264+112", "276+100"].map(p => sample("logo", "24x24+" + p))]) {
  const median = [0, 1, 2].map(c => {
    const sorted = rgb.filter((_, i) => i % 3 === c).sort();
    const mid = sorted.length / 2;
    return (sorted[mid - 1] + sorted[mid]) / 2;
  });
  console.log("#" + Buffer.from(median).toString("hex"));
}
JS
```

To generate a comparison tile, run
`convert docs/design/images/onboarding-welcome.jpg -crop 128x128+861+458 +repage -depth 8 -strip PNG8:sample.png`.
JPEG decoders can differ. The [contrast test](../test/tokens.test.ts) reads the
actual embedded [PNG palette](https://www.w3.org/TR/png-3/#11PLTE), using the
lowest relative luminance as the worst case for dark ink. The light theme's
darkest grain is `#d3d2ce`. Ratios below are rounded for display only.

| Token | RGB | Flat paper | Darkest grain |
|---|---|---:|---:|
| `--ink` | `#0c0b09` | 17.71:1 | 13.00:1 |
| `--ink-soft` | `#2e2c28` | 12.54:1 | 9.21:1 |
| `--ink-muted` | `#524f4a` | 7.34:1 | 5.39:1 |
