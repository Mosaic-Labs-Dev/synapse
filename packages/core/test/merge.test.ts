import { describe, expect, it } from "vitest";
import {
  FakeLlm,
  labelSimilarity,
  loadTunables,
  mergeLectureItems,
  numbersDiffer,
  rewireEdges,
  undoMerge,
  type Embedder,
  type Item,
} from "../src/index.js";

const item = (id: string, label: string): Item => ({
  id,
  label,
  subtopic: "s",
  exampleQuestion: "q",
});

describe("label helpers", () => {
  it("measures shared content words", () => {
    expect(labelSimilarity("The reservation wage", "Reservation wage")).toBe(1);
    expect(labelSimilarity("Reservation wage", "Reservation wage comparative statics")).toBe(0.5);
  });
  it("spots labels that differ only in a number", () => {
    expect(numbersDiffer("Lecture 3 model", "Lecture 4 model")).toBe(true);
    expect(numbersDiffer("Wage gap", "The wage gap")).toBe(false);
  });
});

describe("mergeLectureItems", async () => {
  const tunables = await loadTunables();

  it("needs no vectors when only one lecture has items", async () => {
    const lectures = [
      { fileName: "Empty", items: [] },
      {
        fileName: "Area",
        items: [item("a", "Rectangle area"), item("b", "Triangle area")],
        ungrounded: ["b"],
      },
    ];
    const unavailable: Embedder = {
      async embed() {
        throw new Error("No local model");
      },
    };
    for (const input of [[], lectures.slice(0, 1), lectures.slice(1), lectures]) {
      const result = await mergeLectureItems(new FakeLlm([]), unavailable, input, tunables);
      expect(result).toEqual({ lectures: input, merges: [], judged: 0 });
    }
  });

  it("reports embedding failures when items from different lectures can match", async () => {
    const unavailable: Embedder = {
      async embed() {
        throw new Error("No local model");
      },
    };
    await expect(
      mergeLectureItems(
        new FakeLlm([]),
        unavailable,
        [
          { fileName: "Area", items: [item("a", "Rectangle area")] },
          { fileName: "Empty", items: [] },
          { fileName: "Box", items: [item("b", "Base of a cuboid")] },
        ],
        tunables,
      ),
    ).rejects.toThrow("No local model");
  });

  it("merges exact labels for free and keeps the earliest ID", async () => {
    const llm = new FakeLlm([]);
    const result = await mergeLectureItems(
      llm,
      null,
      [
        { fileName: "L1", items: [item("l1-wage", "Reservation wage")] },
        {
          fileName: "L2",
          items: [item("l2-wage", "reservation  wage"), item("l2-new", "Something else entirely")],
        },
      ],
      tunables,
    );
    expect(result.merges).toMatchObject([
      { mergedId: "l2-wage", survivorId: "l1-wage", pass: "exact-label" },
    ]);
    expect(result.lectures[1]!.items.map((i) => i.id)).toEqual(["l2-new"]);
    expect(llm.requests).toHaveLength(0);
  });

  it("sends similar labels and embedding neighbours to the judge, and merges only 'same'", async () => {
    const embedder: Embedder = {
      embed: async (texts) =>
        texts.map((t) =>
          t.startsWith("Worker surplus") || t.startsWith("Gain from a job") ? [1, 0] : [0, 1],
        ),
    };
    const llm = new FakeLlm([
      JSON.stringify({
        decisions: [
          { itemId: "l2-gain", sameAs: "l1-surplus", reason: "Same idea." },
          { itemId: "l2-other", sameAs: null, reason: "Different." },
        ],
      }),
    ]);
    const result = await mergeLectureItems(
      llm,
      embedder,
      [
        {
          fileName: "L1",
          items: [item("l1-surplus", "Worker surplus"), item("l1-x", "Matching function")],
        },
        {
          fileName: "L2",
          items: [item("l2-gain", "Gain from a job"), item("l2-other", "Matching function shape")],
        },
      ],
      {
        ...tunables,
        number: (id: string) => (id === "C8" ? 1 : tunables.number(id)),
      } as typeof tunables,
    );
    expect(result.judged).toBe(2);
    expect(result.merges.map((m) => `${m.mergedId}>${m.survivorId}`)).toEqual([
      "l2-gain>l1-surplus",
    ]);
    expect(result.lectures[1]!.items.map((i) => i.id)).toEqual(["l2-other"]);
  });

  it("splits the judge's work into requests of C88 new items", async () => {
    expect(tunables.number("C88")).toBe(20);
    const decide = (ids: string[]) =>
      JSON.stringify({ decisions: ids.map((itemId) => ({ itemId, sameAs: null, reason: "" })) });
    const llm = new FakeLlm([decide(["b1", "b2"]), decide(["b3"])]);
    const result = await mergeLectureItems(
      llm,
      null,
      [
        { fileName: "L1", items: [item("a", "Wage gap decomposition")] },
        {
          fileName: "L2",
          items: [
            item("b1", "Wage gap decomposition method"),
            item("b2", "Wage gap decomposition steps"),
            item("b3", "Wage gap decomposition terms"),
          ],
        },
      ],
      {
        ...tunables,
        number: (id: string) => (id === "C88" ? 2 : tunables.number(id)),
      } as typeof tunables,
    );
    expect(llm.requests).toHaveLength(2);
    expect(result.judged).toBe(3);
  });

  it("ignores a judge answer that isn't one of the candidates", async () => {
    const llm = new FakeLlm([
      JSON.stringify({ decisions: [{ itemId: "b", sameAs: "zz", reason: "" }] }),
    ]);
    const result = await mergeLectureItems(
      llm,
      null,
      [
        { fileName: "L1", items: [item("a", "Wage gap decomposition")] },
        { fileName: "L2", items: [item("b", "Wage gap decomposition method")] },
      ],
      tunables,
    );
    expect(result.merges).toEqual([]);
  });
});

describe("rewireEdges and undoMerge", () => {
  const merge = {
    mergedId: "b",
    survivorId: "a",
    pass: "llm-judge" as const,
    reason: "",
    merged: item("b", "B"),
  };
  it("points links at survivors and drops self-links", () => {
    const edges = rewireEdges(
      [
        { from: "b", to: "c", confidence: 0.85, source: "inferred" },
        { from: "a", to: "b", confidence: 0.85, source: "inferred" },
      ],
      [merge],
    );
    expect(edges.map((e) => `${e.from}>${e.to}`)).toEqual(["a>c"]);
  });
  it("brings a merged item back", () => {
    expect(undoMerge([item("a", "A")], merge).map((i) => i.id)).toEqual(["a", "b"]);
  });
});
