import { describe, expect, it } from "vitest";
import { FakeLlm, loadTunables, MemoryStore } from "@synapse/core";
import { statusSummary } from "@synapse/ui";
import { inlineTokenCss } from "@synapse/ui/inline";
import { createApp } from "../src/app.js";

describe("web app", () => {
  it("serves health and student status", async () => {
    const app = createApp({ store: new MemoryStore(), tunables: await loadTunables(), llm: null });

    const health = await app.request("/api/health");
    expect(await health.json()).toEqual({ ok: true, llmConfigured: false });

    const status = await app.request("/api/students/dev/status");
    expect(await status.json()).toMatchObject({ items: 0, queuedQuestions: 0 });
  });

  it("shows a readable summary and keeps the original diagnostics available", async () => {
    const tunables = await loadTunables();
    const app = createApp({ store: new MemoryStore(), tunables, llm: null });
    const page = await app.request("/");
    expect(page.status).toBe(200);
    const body = await page.text();
    const status = { items: 0, edges: 0, queuedQuestions: 0, tunables: tunables.ids().length };
    expect(body).toContain(inlineTokenCss());
    expect(body).toContain("background: var(--paper) var(--grain)");
    expect(body).toContain("color: var(--ink)");
    expect(body).toContain("<h2>Server status</h2>");
    expect(body).toContain(statusSummary(status));
    expect(body).toContain("No language model configured.");
    expect(body).toContain("<summary>Raw diagnostics</summary>");
    const raw = body.match(/<pre id="status">([\s\S]*?)<\/pre>/)?.[1];
    expect(JSON.parse(raw!.replaceAll("&quot;", '"'))).toEqual({
      health: await (await app.request("/api/health")).json(),
      status: await (await app.request("/api/students/dev/status")).json(),
    });
  });

  it("keeps raw diagnostics and design token names in a fixed-width face", async () => {
    const app = createApp({ store: new MemoryStore(), tunables: await loadTunables(), llm: null });
    for (const route of ["/", "/design"]) {
      const body = await (await app.request(route)).text();
      const page = body.replace(inlineTokenCss(), "").replace(/\s+/g, " ");
      expect(page).toContain('pre, code { font-family: "Latin Modern Mono", monospace; }');
      expect(page).toContain("font-family: var(--font-interface);");
      expect(page).toContain("font-family: var(--font-heading);");
    }
  });

  it("previews every shared token without asking a model", async () => {
    const llm = new FakeLlm([]);
    const app = createApp({ store: new MemoryStore(), tunables: await loadTunables(), llm });
    const page = await app.request("/design");
    expect(page.status).toBe(200);
    const body = await page.text();
    const css = inlineTokenCss();
    expect(body).toContain(css);
    expect(body).toContain('<span class="light">Light</span>');
    expect(body).toContain('<span class="dark">Dark</span>');
    for (const token of css.match(/--[a-z-]+(?=:)/g)!) {
      expect(body).toContain(`<code>${token}</code>`);
      expect(body).toContain(`var(${token})`);
    }
    expect(body).toContain("Latin Modern Roman <em>Italic</em>");
    expect(body).toContain("Latin Modern Roman <strong>Bold</strong>");
    expect(llm.requests).toEqual([]);
  });

  it("previews both helpers on a native link without waiting for motion", async () => {
    const app = createApp({ store: new MemoryStore(), tunables: await loadTunables(), llm: null });
    const page = await app.request("/design");
    const preview = (await page.text()).replace(inlineTokenCss(), "").replace(/\s+/g, " ");
    expect(preview).toContain(
      '<a href="/" class="synapse-motion-ink synapse-motion-rule">Synapse</a>',
    );
    expect(preview).toContain(
      "header a { color: var(--ink-muted); border-bottom: thin solid var(--ink-muted);",
    );
    expect(preview).toContain(
      "header a:hover, header a:focus-visible { color: var(--ink); border-color: var(--ink);",
    );
    expect(preview).not.toMatch(/<script|transition|animation|outline:\s*none/i);
  });

  it("reports a configured model without calling it", async () => {
    const llm = new FakeLlm([]);
    const app = createApp({ store: new MemoryStore(), tunables: await loadTunables(), llm });
    expect(await (await app.request("/")).text()).toContain("Language model configured.");
    expect(llm.requests).toEqual([]);
  });
});
