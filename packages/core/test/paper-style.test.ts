import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import {
  emptyMap,
  extractMap,
  initialCourse,
  Item,
  JsonFileStore,
  type ExtractedCourse,
  type LlmClient,
} from "../src/index.js";
import { geometryCourse } from "./fixtures/geometry/course.js";

async function extract() {
  const { llm, documents, replyCount } = geometryCourse();
  const client: LlmClient = {
    async complete(request) {
      const data = JSON.parse((await llm.complete(request)).text);
      if (data.items) data.items[0].topicPath = ["Intermediate group"];
      if (data.questions) {
        expect(request.system).toContain("interpret diagram");
        const [first, second] = data.questions[0].parts;
        first.style = {
          format: "calculation",
          notation: "with units",
          scaffolding: "guided steps",
          demand: "apply",
          diagram: "interpret diagram",
          answer: "private answer",
        };
        second.style = { format: "Exam.pdf: private question and key" };
      }
      if (data.parts) data.parts[0].secondary = ["l2-volume"];
      return { text: JSON.stringify(data) };
    },
  };
  let course!: ExtractedCourse;
  await extractMap(client, documents, emptyMap(), {
    async save(result) {
      course = result;
    },
  });
  expect(llm.requests).toHaveLength(replyCount);
  return course;
}

async function publish(course: ExtractedCourse) {
  const dir = await mkdtemp(join(tmpdir(), "paper-style-"));
  await initialCourse(dir, "dev").save(course, "Prefer visual explanations");
  return (await new JsonFileStore(dir).load("dev"))!;
}

it("publishes only structural cues for the tested item, preserving its path and provenance", async () => {
  const course = await extract();
  const paper = course.papers[0]!;
  expect(paper.itemShares).toEqual({ "l1-area": 1 / 3, "l2-volume": 2 / 3 });
  expect(paper.parts[1]?.style).toBeUndefined();
  expect(JSON.stringify(paper)).not.toContain("private answer");
  // Revalidate data from a checkpoint and collapse duplicate cues.
  paper.parts[0]!.style!.push("calculation", "private key");
  const saved = await publish(course);
  expect(saved.profile).toBe("Prefer visual explanations");
  const [primary, secondary] = saved.map.items;
  expect(primary?.topicPath).toContain("Intermediate group");
  expect(primary).toMatchObject(course.map.items[0]!);
  expect(primary?.paperStyle?.sort()).toEqual(
    [
      "calculation",
      "with units",
      "guided steps",
      "apply",
      "interpret diagram",
      "multipart",
      "printed marks",
      "unequal part marks",
    ].sort(),
  );
  expect(secondary?.paperStyle).toBeUndefined();
  expect(course.map.items[0]?.paperStyle).toBeUndefined();
  expect(Item.safeParse({ ...primary, paperStyle: ["Exam.pdf"] }).success).toBe(false);
});

it("withholds cues from protected or mismatched sources, even with the same part IDs", async () => {
  const course = await extract();
  const paper = course.papers[0]!;
  course.papers.push({ ...paper, fileName: "unknown.pdf" }, { ...paper, year: null });
  Object.assign(paper, { reserved: true });
  const saved = await publish(course);
  expect(saved.map.items.every((item) => item.paperStyle === undefined)).toBe(true);
});
