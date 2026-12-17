import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderMaths } from "@vanilla/ui/maths";

describe("shared maths", () => {
  const fraction = String.raw`\frac{1}{2}`;

  it("keeps the same LaTeX fraction inline in prose or on its own line", () => {
    const inline = renderMaths(fraction, "inline");
    const display = renderMaths(fraction, "display");
    const prose = `Take ${inline} of the distance.`;
    expect(prose).toMatch(/^Take <span .*<\/span> of the distance\.$/);
    expect(inline).not.toMatch(/display="block"|<div/);
    expect(display).toMatch(/^<div .*<math [^>]*display="block".*<\/div>$/);
    for (const result of [inline, display]) {
      expect(result).toContain('<math xmlns="http://www.w3.org/1998/Math/MathML"');
      expect(result).toContain("<mfrac><mn>1</mn><mn>2</mn></mfrac>");
      expect(result).toContain(`<annotation encoding="application/x-tex">${fraction}</annotation>`);
      expect(result).not.toMatch(/aria-hidden|katex-html|<img|<link|<script/);
    }
  });

  it("keeps aligned steps in separate rows with an equality column", () => {
    const latex = String.raw`\begin{aligned}x^2+2x+1&=(x+1)^2\\x&=1\end{aligned}`;
    const display = renderMaths(latex, "display");
    expect(display).toContain('columnalign="right left"');
    expect(display.match(/<mtr>/g)).toHaveLength(2);
    expect(display.match(/<mo>=<\/mo>/g)).toHaveLength(2);
    const css = readFileSync(new URL(import.meta.resolve("@vanilla/ui/maths.css")), "utf8");
    expect(css).toContain('mtable[columnalign="right left"]');
    expect(css).not.toMatch(/@import|url\(/);
  });

  it("renders MathLive shortcuts upright while retaining the field value", () => {
    const latex = String.raw`\exponentialE^{\imaginaryI x}\differentialD x`;
    const result = renderMaths(latex, "inline");
    for (const letter of ["e", "i", "d"]) {
      expect(result).toContain(`<mi mathvariant="normal">${letter}</mi>`);
    }
    expect(result).toContain(`<annotation encoding="application/x-tex">${latex}</annotation>`);
  });

  it.each([
    String.raw`\mathbb{R}`,
    String.raw`\mathbf{x}`,
    String.raw`\cancel{x}`,
    String.raw`\boxed{1}`,
    String.raw`\rule{2em}{1pt}`,
    String.raw`\begin{array}{c|c}a&b\end{array}`,
    String.raw`\begin{array}{c}a\\\hline b\end{array}`,
    String.raw`\begin{array}{|c|}x\end{array}`,
    String.raw`\def\R{\mathbb{R}}x\in\R`,
  ])("preserves source when MathML would lose meaning: %s", (latex) => {
    expect(renderMaths(latex, "display")).toContain(
      `<code>${latex.replaceAll("&", "&amp;")}</code>`,
    );
  });

  it("keeps arrays without rules typeset", () => {
    expect(renderMaths(String.raw`\begin{array}{cc}a&b\end{array}`, "display")).toContain(
      "<mtable",
    );
  });

  it("escapes markup both in mathematical text and the original annotation", () => {
    const result = renderMaths(String.raw`\text{<strong>two</strong>}`, "inline");
    expect(result).toContain("<mtext>&lt;strong&gt;two&lt;/strong&gt;</mtext>");
    expect(result).toContain(String.raw`\text{&lt;strong&gt;two&lt;/strong&gt;}</annotation>`);
    expect(result).not.toContain("<strong>");
  });

  it("preserves malformed input as text in the requested layout", () => {
    const broken = String.raw`\frac{</code><img>&lt;`;
    const result = renderMaths(broken, "display");
    expect(result).toContain(String.raw`<code>\frac{&lt;/code&gt;&lt;img&gt;&amp;lt;</code>`);
    expect(result).toMatch(/^<div .*<\/div>$/);
    expect(result).not.toContain("<img");
  });

  it.each([
    String.raw`\href{https://example.invalid/}{link}`,
    String.raw`\includegraphics{https://example.invalid/figure}`,
    String.raw`\htmlStyle{color:red}{x}`,
    String.raw`\placeholder{}`,
    String.raw`\def\repeat{\repeat}\repeat`,
  ])("leaves an untrusted or unsupported expression literal: %s", (latex) => {
    expect(renderMaths(latex, "inline")).toContain(`<code>${latex}</code>`);
  });

  it("isolates macro definitions between expressions", () => {
    const definition = String.raw`\gdef\lesson{x}\lesson`;
    expect(renderMaths(definition, "display")).toContain("<mi>x</mi>");
    expect(renderMaths(String.raw`\lesson`, "inline")).toContain(String.raw`<code>\lesson</code>`);
  });
});
