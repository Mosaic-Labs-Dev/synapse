import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  emptyStudentData,
  JsonFileStore,
  loadOrCreate,
  MemoryStore,
  type Store,
  type StudentData,
} from "../src/index.js";

function sampleData(): StudentData {
  const data = emptyStudentData("student-1");
  data.map.items.push(
    {
      id: "mpl",
      label: "Marginal product of labour",
      source: { fileName: "week1.pdf", pages: [3] },
    },
    { id: "labour-demand", label: "Derive labour demand", topicId: "demand" },
  );
  data.map.edges.push({ from: "mpl", to: "labour-demand", confidence: 0.8, source: "stated" });
  data.learner.abilities["mpl"] = { mean: 0.3, uncertainty: 1.1 };
  data.learner.fsrs["mpl"] = {
    stability: 2.3,
    difficulty: 5,
    lastReview: "2026-12-14T10:00:00.000Z",
    due: "2026-12-16T10:00:00.000Z",
  };
  data.learner.tunableOverrides["B7"] = {
    manual: { value: 0.95, setAt: "2026-12-15T09:00:00.000Z" },
  };
  data.queue.push({
    id: "q1",
    format: "multiple-choice",
    prompt: "What happens to labour demand when the wage rises?",
    itemIds: ["labour-demand"],
    options: ["Rises", "Falls", "No change", "Depends on supply"],
    correctOption: 1,
    rubric: [{ itemId: "labour-demand", marks: 1, criteria: "Picks 'Falls'" }],
    difficulty: null,
    createdAt: "2026-12-15T09:00:00.000Z",
  });
  return data;
}

let tempDir: string | undefined;
afterEach(async () => {
  if (tempDir) await rm(tempDir, { recursive: true, force: true });
  tempDir = undefined;
});

const stores: Array<[string, () => Promise<Store>]> = [
  ["MemoryStore", async () => new MemoryStore()],
  [
    "JsonFileStore",
    async () => {
      tempDir = await mkdtemp(join(tmpdir(), "vanilla-store-"));
      return new JsonFileStore(tempDir);
    },
  ],
];

describe.each(stores)("%s", (_name, makeStore) => {
  it("returns null for an unknown student", async () => {
    expect(await (await makeStore()).load("nobody")).toBeNull();
  });

  it("round-trips the map, learner record and queue", async () => {
    const store = await makeStore();
    await store.save(sampleData());
    expect(await store.load("student-1")).toEqual(sampleData());
  });

  it("deletes a student", async () => {
    const store = await makeStore();
    await store.save(sampleData());
    await store.delete("student-1");
    expect(await store.load("student-1")).toBeNull();
  });

  it("rejects data that breaks the schema", async () => {
    const store = await makeStore();
    const bad = sampleData();
    bad.map.edges[0]!.confidence = 2;
    await expect(store.save(bad)).rejects.toThrow();
  });

  it("lists saved records, sorted", async () => {
    const store = await makeStore();
    expect(await store.list!()).toEqual([]);
    await store.save(sampleData());
    await store.save(emptyStudentData("a-course"));
    expect(await store.list!()).toEqual(["a-course", "student-1"]);
  });

  it("starts new students with an empty record", async () => {
    const data = await loadOrCreate(await makeStore(), "new-student");
    expect(data).toEqual(emptyStudentData("new-student"));
  });
});

describe("JsonFileStore", () => {
  it("loads and resaves older queues intact alongside the learner and map", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "vanilla-store-"));
    const store = new JsonFileStore(tempDir);
    const data = sampleData();
    const { options: _options, correctOption: _key, ...old } = data.queue[0]!;
    const queue = [
      { ...old, rubric: [], source: "old-file" },
      { ...old, id: "q2", rubric: [{ ...old.rubric[0]!, originalPage: 2 }] },
      { ...old, id: "q3", options: ["one"], correctOption: 9 },
      { ...data.queue[0]!, id: "q4", version: 1, answerType: "single-choice" },
    ];
    const original = { ...data, queue };
    await writeFile(join(tempDir, "student-1.json"), JSON.stringify(original));
    const loaded = await store.load("student-1");
    expect(loaded).toStrictEqual(original);
    await store.save(loaded!);
    expect(await store.load("student-1")).toStrictEqual(original);
  });

  it("refuses student IDs that aren't safe file names", async () => {
    const store = new JsonFileStore("unused");
    await expect(store.load("../etc/passwd")).rejects.toThrow(/may only use/);
  });
});
