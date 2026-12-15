import { describe, expect, it } from "vitest";
import { loadTunables, MemoryStore } from "@synapse/core";
import { createApp } from "../src/app.js";

describe("web app", () => {
  it("serves health and student status", async () => {
    const app = createApp({ store: new MemoryStore(), tunables: await loadTunables(), llm: null });

    const health = await app.request("/api/health");
    expect(await health.json()).toEqual({ ok: true, llmConfigured: false });

    const status = await app.request("/api/students/dev/status");
    expect(await status.json()).toMatchObject({ items: 0, queuedQuestions: 0 });
  });
});
