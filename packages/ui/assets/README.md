# Bundled fonts

## Latin Modern Roman and Mono

The theme embeds four unmodified OpenType files from Bogusław Jackowski and
Janusz M. Nowacki, *Latin Modern*, distribution 2.005. Copyright 2003–2021
B. Jackowski and J. M. Nowacki on behalf of TeX Users Groups. Donald Knuth
designed the original Computer Modern family. Keep the
[GUST Font License](latin-modern/GUST-FONT-LICENSE.TXT) and access to the
[complete distribution](https://mirrors.ctan.org/fonts/lm.zip) with the fonts.
See [CTAN](https://ctan.org/pkg/lm) for the package and maintenance status.
These fonts retain their own licence.

Compare SHA-256 against the files under `fonts/opentype/public/lm` in a TeX
distribution or the matching names in the archive.

```text
22deb6d3be3ffcb40b33f0e010afb256c677d97c2a2bdee1f5740cdc97751558  lmmono10-regular.otf
102fe06c430a8b681b2bf6876b7cd967ae4d47b4b6b41d915eb7913b726d9fb1  lmroman10-bold.otf
c1fce25075567bb8dbf2151658c3b442690041db17a2d49fc9e55905ea5b7169  lmroman10-italic.otf
1aa18cfefa58132c52ce5de70db1fd1154201c19cd2b2cdaffba4906a33e6852  lmroman10-regular.otf
```

The [inline helper](../src/inline.ts) includes this notice of licence and the
distribution URL in CSS comments. The browser loads only local data URLs.
CSS size includes the four full fonts, base64 overhead and both grain tiles.

The web app uses Mono for raw diagnostics and token names. To verify the
fixed pitch, inspect the font's `post` and `hmtx` tables. The `isFixedPitch`
flag is set and every printable ASCII glyph has the same advance width.

## Earlier specimens

The files below remain available to reproduce [#116](https://github.com/Mosaic-Labs-Dev/vanilla/issues/116).
The current stylesheet omits them.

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
two parts of the brush stroke. The sampling windows reflect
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

## Dark paper

[A29](../../../docs/parameters.md#a29) swaps the paper and primary ink sampled above.
For each sRGB byte, subtract the light value from the sum of the paper and
primary ink bytes and clamp the result to the byte range. This reverses the
ink hierarchy and the grain highlights together. The flat paper becomes
`#0c0b09` and the brightest grain is `#2d2c29`. The texture uses the same pixel
indices as the light tile. Only its palette and the palette checksum change.

The [contrast test](../test/tokens.test.ts) checks every ink against flat paper
and all 79 palette entries in each embedded tile. These are minimum ratios
against the texture, rounded for display. All comparisons use unrounded
values and the same [WCAG normal-text requirement](https://www.w3.org/TR/WCAG22/#contrast-minimum)
as [A23](../../../docs/parameters.md#a23). The visual match remains a design
judgement pending [review](../../../docs/decisions/0130-dark-theme.md).

| Token | RGB | Flat paper | Brightest grain |
|---|---|---:|---:|
| `--ink` | `#f4f3ee` | 17.71:1 | 12.57:1 |
| `--ink-soft` | `#d2d2cf` | 12.98:1 | 9.22:1 |
| `--ink-muted` | `#aeafad` | 8.93:1 | 6.34:1 |

Reproduce the [dark tile](grain-dark.png) in memory from the repository root
with Node 24. The [PNG checksum](https://www.w3.org/TR/png-3/#5CRC-algorithm)
covers the chunk name and data.

```sh
node --input-type=module <<'JS'
import { deepStrictEqual } from "node:assert";
import { readFileSync } from "node:fs";
import { crc32 } from "node:zlib";
const dir = "packages/ui/assets/";
const tile = readFileSync(dir + "grain.png");
const paper = Buffer.from("f4f3ee", "hex");
const ink = Buffer.from("0c0b09", "hex");
const palette = tile.indexOf("PLTE");
const start = palette + 4;
const end = start + tile.readUInt32BE(palette - 4);
for (let i = start; i < end; i++) {
  const c = (i - start) % 3;
  tile[i] = Math.min(255, Math.max(0, paper[c] + ink[c] - tile[i]));
}
tile.writeUInt32BE(crc32(tile.subarray(palette, end)), end);
deepStrictEqual(tile, readFileSync(dir + "grain-dark.png"));
JS
```
