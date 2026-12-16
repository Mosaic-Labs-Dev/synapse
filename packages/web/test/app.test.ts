import { describe, expect, it } from "vitest";
import { FakeLlm, loadTunables, MemoryStore } from "@synapse/core";
import { statusSummary } from "@synapse/ui";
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

  it("reports a configured model without calling it", async () => {
    const llm = new FakeLlm([]);
    const app = createApp({ store: new MemoryStore(), tunables: await loadTunables(), llm });
    expect(await (await app.request("/")).text()).toContain("Language model configured.");
    expect(llm.requests).toEqual([]);
  });
});
