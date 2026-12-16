import { describe, expect, it } from "vitest";
import { inlineTokenCss } from "@synapse/ui/inline";

const css = inlineTokenCss();

// WCAG 2.2 relative luminance and contrast ratio (A23).
function luminance(rgb: Buffer): number {
  function linear(byte: number) {
    const c = byte / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }
  return 0.2126 * linear(rgb[0]!) + 0.7152 * linear(rgb[1]!) + 0.0722 * linear(rgb[2]!);
}

function colour(token: string): Buffer {
  const hex = new RegExp(`${token}: #([a-f0-9]{6});`).exec(css)?.[1];
  expect(hex, token).toBeDefined();
  return Buffer.from(hex!, "hex");
}

// For an indexed PNG, PLTE bounds every pixel the browser can paint. Check the
// full palette, even if some entries go unused. Fail if the image format changes.
function grainLuminances(): number[] {
  const encoded = /--grain: url\("data:image\/png;base64,([^"]+)"\);/.exec(css)?.[1];
  const png = Buffer.from(encoded!, "base64");
  expect(png[25]).toBe(3); // IHDR colour type 3, indexed colour
  const palette = png.indexOf("PLTE");
  expect(palette).toBeGreaterThan(0);
  const bytes = png.readUInt32BE(palette - 4);
  expect(bytes).toBeGreaterThan(0);
  const entries = png.subarray(palette + 4, palette + 4 + bytes);
  const values = [];
  for (let i = 0; i < entries.length; i += 3) values.push(luminance(entries.subarray(i, i + 3)));
  return values;
}

describe("shared light theme", () => {
  it("meets normal-text AA on flat paper and the darkest grain for every ink", () => {
    const inks = css.match(/--ink[\w-]*(?=:)/g);
    expect(inks).toEqual(expect.arrayContaining(["--ink", "--ink-soft", "--ink-muted"]));
    const paper = luminance(colour("--paper"));
    const darkest = Math.min(...grainLuminances());
    expect(darkest).toBeLessThan(paper);
    for (const ink of inks!) {
      const foreground = luminance(colour(ink));
      for (const background of [paper, darkest]) {
        expect((background + 0.05) / (foreground + 0.05), ink).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("embeds all fonts, notices and the grain with system fallbacks and a true italic", () => {
    expect(css).not.toMatch(/@import|url\((?!"data:)|<\/style/i);
    expect(css.match(/data:font\/woff2;base64,d09GMg/g)).toHaveLength(3);
    expect(css).toContain("The Bodoni Moda Project Authors");
    expect(css).toContain("The DM Sans Project Authors");
    expect(css).toContain("SIL OPEN FONT LICENSE Version 1.1");
    expect(css).toMatch(/font-family: "Bodoni Moda";\s*font-style: italic;/);
    expect(css).toContain('--font-heading: "Bodoni Moda", Georgia, "Times New Roman", serif;');
    expect(css).toContain('--font-interface: "DM Sans", system-ui, sans-serif;');
  });
});
