import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FakeLlm } from "@synapse/core";
import { expect, it, vi } from "vitest";
import { llmFromEnv } from "../src/llm-provider.js";

vi.mock("../src/llm-provider.js", () => ({ llmFromEnv: vi.fn() }));

it("keeps current lecture checks and the winning reason in the offline link CLI", async () => {
  const passage = "To find volume, first find the base area.";
  const stated = {
    from: "area",
    to: "volume",
    source: "stated",
    confidence: 0.95,
    ambiguous: false,
    reason: "Area comes first.",
    evidence: passage,
  };
  const stale = {
    ...stated,
    reason: "Different reason.",
    evidence: "Synthetic rejected citation.",
  };
  const llm = new FakeLlm([JSON.stringify({ links: [stated, stale] })]);
  vi.mocked(llmFromEnv).mockReturnValue({ provider: "openai", model: "fake", llm });
  const fileName = "L1.pdf";
  const items = [
    { id: "area", label: "Area" },
    { id: "volume", label: "Volume", sourceQuote: passage, source: { fileName, pages: [1] } },
  ];
  const dir = await mkdtemp(join(tmpdir(), "synapse-links-"));
  const original = process.argv;
  const output = vi.spyOn(console, "log").mockImplementation(() => {});
  try {
    const input = join(dir, "items.json");
    await writeFile(input, JSON.stringify([{ fileName, items, ungrounded: [] }]));
    process.argv = [process.execPath, "links.ts", input];
    await import("../src/cli/links.js");

    const result = JSON.parse(await readFile(join(dir, "links.json"), "utf8"));
    expect(result.edges).toMatchObject([{ from: "area", to: "volume", source: "stated" }]);
    expect(result.proposed[1].downgrade.evidence).toBe(stale.evidence);
    expect(result.log).toEqual([
      "Proposal 2 changed from stated to inferred (citation differs from target passage).",
    ]);
    const summary = await readFile(join(dir, "links.md"), "utf8");
    expect(summary).toContain("| stated | Area comes first. |");
    expect(summary).toContain(result.log[0]);
    expect(summary).not.toContain(stale.evidence);
    expect(JSON.stringify(output.mock.calls)).not.toContain(stale.evidence);
  } finally {
    process.argv = original;
    output.mockRestore();
    await rm(dir, { recursive: true, force: true });
  }
});

it("omits an earlier out-of-scope duplicate from both hand-check reports", async () => {
  vi.resetModules();
  const reply = (reason: string) =>
    JSON.stringify({
      links: [
        { from: "a", to: "b", source: "inferred", confidence: 0.85, ambiguous: false, reason },
      ],
    });
  const llm = new FakeLlm([reply("Rejected explanation"), reply("Accepted explanation")]);
  vi.mocked(llmFromEnv).mockReturnValue({ provider: "openai", model: "fake", llm });
  const lectures = ["a", "b"].map((id) => ({ fileName: id, items: [{ id, label: id }] }));
  const dir = await mkdtemp(join(tmpdir(), "synapse-links-"));
  const original = process.argv;
  const output = vi.spyOn(console, "log").mockImplementation(() => {});
  try {
    const input = join(dir, "items.json");
    await writeFile(input, JSON.stringify(lectures));
    process.argv = [process.execPath, "links.ts", input];
    await import("../src/cli/links.js");
    const result = JSON.parse(await readFile(join(dir, "links.json"), "utf8"));
    expect(result.rejected).toMatchObject([{ reason: "target outside the requesting lecture" }]);
    for (const file of ["links.md", "links-handcheck.md"]) {
      const report = await readFile(join(dir, file), "utf8");
      expect(report).toContain("Accepted explanation");
      expect(report).not.toContain("Rejected explanation");
    }
  } finally {
    process.argv = original;
    output.mockRestore();
    await rm(dir, { recursive: true, force: true });
  }
});
