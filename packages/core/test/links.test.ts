import { describe, expect, it } from "vitest";
import { checkLinks, FakeLlm, proposeLinks, type Item, type ProposedLink } from "../src/index.js";

const item = (id: string): Item => ({ id, label: id, subtopic: "s" });
const items = ["a", "b", "c", "d", "e"].map(item);
const link = (from: string, to: string, confidence = 0.8): ProposedLink => ({
  from,
  to,
  confidence,
  source: "inferred",
  reason: "",
});

describe("checkLinks", () => {
  it("rejects unknown IDs and self-links, and keeps the most confident duplicate", () => {
    const result = checkLinks(items, [
      link("a", "zz"),
      link("a", "a"),
      link("a", "b", 0.5),
      link("a", "b", 0.9),
    ]);
    expect(result.rejected.map((r) => r.reason)).toEqual([
      "unknown item ID",
      "an item can't be its own prerequisite",
    ]);
    expect(result.edges).toEqual([{ from: "a", to: "b", confidence: 0.9, source: "inferred" }]);
  });

  it("turns a cycle into a learn-together group and keeps links in and out of it", () => {
    const result = checkLinks(items, [
      link("a", "b"),
      link("b", "c"),
      link("c", "b"),
      link("c", "d"),
    ]);
    expect(result.learnTogether).toEqual([{ itemIds: ["b", "c"] }]);
    expect(result.edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(["a>b", "c>d"]);
    expect(result.log[0]).toMatch(/learn together/);
  });

  it("removes indirect links (A3)", () => {
    const result = checkLinks(items, [link("a", "b"), link("b", "c"), link("a", "c")]);
    expect(result.edges.map((e) => `${e.from}>${e.to}`)).toEqual(["a>b", "b>c"]);
    expect(result.indirect.map((e) => `${e.from}>${e.to}`)).toEqual(["a>c"]);
  });
});

describe("proposeLinks", () => {
  it("asks once per lecture, offering earlier items only as prerequisites", async () => {
    const llm = new FakeLlm([
      JSON.stringify({ links: [link("a", "b")] }),
      JSON.stringify({ links: [link("b", "c")] }),
    ]);
    const links = await proposeLinks(llm, [
      { fileName: "L1.pdf", items: [item("a"), item("b")] },
      { fileName: "L2.pdf", items: [item("c")] },
    ]);
    expect(links).toHaveLength(2);
    const second = llm.requests[1]!.messages[0]!.content;
    expect(second).toMatch(/Earlier items[^]*\na \|[^]*Target items, from L2.pdf:\nc \|/);
  });
});
