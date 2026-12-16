// Automated WCAG 2.2 AA checks on the development pages (#183). See
// packages/ui/test/accessibility.test.ts for why colour contrast is skipped here.
import axe from "axe-core";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { designPage } from "../src/design-page.js";
import { statusPage } from "../src/status-page.js";

const WCAG_22_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function violations(html: string) {
  const { window } = new JSDOM(html, { runScripts: "outside-only" });
  window.eval(axe.source);
  const run = (window as unknown as { axe: typeof axe }).axe.run;
  const result = await run(window.document as Parameters<typeof axe.run>[0], {
    runOnly: { type: "tag", values: WCAG_22_AA },
    rules: { "color-contrast": { enabled: false } },
  });
  window.close();
  return result.violations.map(({ id, help, nodes }) => ({ id, help, nodes: nodes.length }));
}

const counts = { items: 3, edges: 2, queuedQuestions: 1, tunables: 40 };

describe("development pages meet WCAG 2.2 AA automated checks", () => {
  for (const upload of [false, true]) {
    for (const llmConfigured of [false, true]) {
      it(`status page (upload ${upload}, model ${llmConfigured})`, async () => {
        const html = String(await statusPage({ ok: true, llmConfigured }, counts, upload));
        expect(await violations(html)).toEqual([]);
      });
    }
  }

  it("design page", async () => {
    expect(await violations(String(await designPage()))).toEqual([]);
  });
});
