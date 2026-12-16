import { expect, it } from "vitest";
import {
  checkLinks,
  classifyDocument,
  extractLectureItems,
  findGaps,
  loadTunables,
  mergeLectureItems,
  proposeLinks,
  readPastPaper,
  readSyllabus,
} from "../src/index.js";
import { geometryCourse } from "./fixtures/geometry/course.js";

it("replays the mixed upload offline, keeping the first area item through paper tagging", async () => {
  const { documents, files, llm, replyCount } = geometryCourse();
  const tunables = await loadTunables();
  const classified = await Promise.all(
    documents.map((doc) => classifyDocument(llm, doc, tunables)),
  );
  expect(findGaps(classified)).toEqual([]);
  expect(classified).toMatchObject([
    { fileName: files.second.name, kind: "lecture", number: 2 },
    { fileName: files.paper.name, kind: "past-paper", year: 2025 },
    { fileName: files.outline.name, kind: "syllabus" },
    { fileName: files.first.name, kind: "lecture", number: 1 },
  ]);

  const syllabus = await readSyllabus(llm, files.outline);
  expect(syllabus.topics.map((topic) => topic.id)).toEqual(["rectangles", "cuboids"]);
  const lectures = await Promise.all(
    [files.first, files.second].map((doc) => extractLectureItems(llm, doc, syllabus.topics)),
  );
  for (const lecture of lectures) {
    expect(lecture.ungrounded).toEqual([]);
    expect(lecture.uncoveredSections).toEqual([]);
  }

  const merged = await mergeLectureItems(llm, null, lectures, tunables);
  expect(merged.merges).toMatchObject([
    { mergedId: "l2-base", survivorId: "l1-area", pass: "llm-judge" },
  ]);
  const items = merged.lectures.flatMap((lecture) => lecture.items);
  expect(items).toMatchObject([
    { id: "l1-area", topicId: "rectangles" },
    { id: "l2-volume", topicId: "cuboids" },
  ]);
  const links = checkLinks(merged.lectures, await proposeLinks(llm, merged.lectures));
  expect(links.rejected).toEqual([]);
  expect(links.edges).toMatchObject([{ from: "l1-area", to: "l2-volume", source: "stated" }]);

  const paper = await readPastPaper(llm, files.paper, classified[1]!.year, items);
  expect(paper.unmapped).toEqual([]);
  expect(paper.rejectedTags).toEqual([]);
  expect(paper.tags).toEqual([
    { partId: "Q1(a)", primary: ["l1-area"], secondary: [] },
    { partId: "Q1(b)", primary: ["l2-volume"], secondary: ["l1-area"] },
  ]);
  // Only the primary item earns the printed marks for each part (C36).
  expect(paper.itemShares).toEqual({ "l1-area": 1 / 3, "l2-volume": 2 / 3 });
  expect(llm.requests).toHaveLength(replyCount);
});

it("starts each replay with an independent reply queue", async () => {
  const tunables = await loadTunables();
  const first = geometryCourse();
  const second = geometryCourse();
  const read = ({ files, llm }: ReturnType<typeof geometryCourse>) =>
    classifyDocument(llm, files.second, tunables);
  expect(await read(first)).toEqual(await read(second));
  expect(first.llm.requests).toHaveLength(1);
  expect(second.llm.requests).toHaveLength(1);
});
