import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { emptyStudentData, JsonFileStore } from "@vanilla/core";
import type { Hono } from "hono";
import { expect, it, vi } from "vitest";

vi.mock("@hono/node-server", () => ({ serve: vi.fn() }));
vi.mock("../src/llm-provider.js", () => ({
  llmFromEnv: () => ({ llm: null, missingKey: "test" }),
}));

it("binds the development server only to IPv4 loopback", async () => {
  await import("../src/main.js");
  expect(serve).toHaveBeenCalledWith(
    expect.objectContaining({ hostname: "127.0.0.1" }),
    expect.any(Function),
  );
});

it.each([undefined, ""])(
  "reads the legacy directory when VANILLA_DATA_DIR is %j",
  async (value) => {
    const dir = await mkdtemp(join(tmpdir(), "vanilla-web-"));
    try {
      const student = emptyStudentData("returning");
      student.map.items.push({ id: "area", label: "Area" });
      await new JsonFileStore(dir).save(student);
      vi.stubEnv("SYNAPSE_DATA_DIR", dir);
      vi.stubEnv("VANILLA_DATA_DIR", value);
      vi.resetModules();
      vi.mocked(serve).mockClear();
      await import("../src/main.js");

      // Call the actual route handler without opening a socket.
      const handle = vi.mocked(serve).mock.lastCall![0].fetch as Hono["fetch"];
      const response = await handle(new Request("http://localhost/api/students/returning/status"));
      expect(await response.json()).toMatchObject({ items: 1 });
    } finally {
      vi.unstubAllEnvs();
      await rm(dir, { recursive: true, force: true });
    }
  },
);
