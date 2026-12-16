// Automated WCAG 2.2 AA checks on shared output (#183). Colour contrast is
// checked from the tokens in tokens.test.ts (A23): jsdom has no layout, so
// axe can't compute it here. docs/design/accessibility.md lists the manual checks.
import axe from "axe-core";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { renderMaths } from "../src/maths.js";

const WCAG_22_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function violations(html: string) {
  const { window } = new JSDOM(html, { runScripts: "outside-only" });
  window.eval(axe.source);
  const run = (window as unknown as { axe: typeof axe }).axe.run;
  const result = await run(window.document as Parameters<typeof axe.run>[0], {
    runOnly: { type: "tag", values: WCAG_22_AA },
    // Both need layout, which jsdom lacks; in jsdom target-size passes anything.
    rules: { "color-contrast": { enabled: false }, "target-size": { enabled: false } },
  });
  window.close();
  return result.violations.map(({ id, help, nodes }) => ({ id, help, nodes: nodes.length }));
}

function page(body: string) {
  return `<!doctype html><html lang="en"><head><title>Check</title></head><body><main>${body}</main></body></html>`;
}

describe("shared output meets WCAG 2.2 AA automated checks", () => {
  it("passes on a page with inline and display maths", async () => {
    const body = [
      `<p>Take ${renderMaths(String.raw`\frac{1}{2}`, "inline")} of the distance.</p>`,
      renderMaths(String.raw`\begin{aligned}x^2+2x+1&=(x+1)^2\\x&=1\end{aligned}`, "display"),
      renderMaths(String.raw`\int_a^b \exponentialE^{\imaginaryI x}\differentialD x`, "display"),
      `<p>${renderMaths(String.raw`\mathbb{R}`, "inline")} falls back to text.</p>`,
    ].join("");
    expect(await violations(page(body))).toEqual([]);
  });

  it("finds a known failure, so the check is live", async () => {
    const found = await violations(page(`<img src="x.png"><button></button>`));
    expect(found.map((v) => v.id)).toEqual(expect.arrayContaining(["image-alt", "button-name"]));
  });
});
