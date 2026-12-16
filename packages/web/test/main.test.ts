import { serve } from "@hono/node-server";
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
