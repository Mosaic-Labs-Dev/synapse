# Vanilla logo

Use the [original square logo](../images/logo.jpg) when the ink-drop V and the name should appear together on paper. The [project README](../../../README.md) uses this file. Keep its background and proportions intact.

Use the **mark** alone where the name is already clear, or the **wordmark** for a horizontal space. The separate assets have transparent backgrounds. Choose ink on a light surface and paper on a dark surface.

| Asset | Ink SVG | Ink PNG | Paper PNG |
| --- | --- | --- | --- |
| Mark | [mark.svg](mark.svg) | [mark.png](mark.png) | [mark-paper.png](mark-paper.png) |
| Wordmark | [wordmark.svg](wordmark.svg) | [wordmark.png](wordmark.png) | [wordmark-paper.png](wordmark-paper.png) |

Keep the aspect ratio and leave the brush tip uncropped. Use the PNG if a viewer drops the SVG grain or mask. Give the logo the accessible name “Vanilla” when it identifies the product. Use empty alt text beside the same visible name. If the mark is a button, name the action on the button.

## Source and reuse

[The original commit](https://github.com/Mosaic-Labs-Dev/vanilla/commit/9738fcea5e5d93440d999e87a6515f4130588650) added the square JPEG in [#245](https://github.com/Mosaic-Labs-Dev/vanilla/pull/245#issuecomment-7756305677). The mark and wordmark here are derived from that cropped reference. The original artist and the terms for distributing adaptations have yet to be confirmed. See [#515](https://github.com/Mosaic-Labs-Dev/vanilla/issues/515) before reusing these assets. This guide grants no additional permissions.

## Export

The SVG paths follow the shapes and lettering in the [design reference](../README.md#visual-direction). The brush grain approximates the original texture and may vary by renderer. The letters are outlines, so no font is needed. The colours come from [A20 ink](../../parameters.md#a20) and [A18 paper](../../parameters.md#a18).

To regenerate the PNGs from this directory with Inkscape 1.4, run the following commands. They leave the SVGs and original JPEG unchanged.

```sh
for part in mark wordmark; do
  inkscape "$part.svg" --export-background-opacity=0 --export-filename="$part.png"
  sed 's/#0c0b09/#f4f3ee/g' "$part.svg" |
    inkscape --pipe --export-background-opacity=0 --export-filename="$part-paper.png"
done
```
