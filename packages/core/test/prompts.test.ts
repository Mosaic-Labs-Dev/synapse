import { mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadPrompt, PROMPTS_DIR } from "../src/prompts/prompts.js";
import { FakeLlm, generateShortAnswer, prepareTextLesson, type CourseMap } from "../src/index.js";

const FILE = /^([a-z0-9]+(?:-[a-z0-9]+)*)\.v([1-9][0-9]*)\.txt$/;

// Any change to a prompt's text fails here. Add a new version's file instead of
// editing one, then update the snapshot for the new file (#157).
describe("prompt files", () => {
  const files = readdirSync(PROMPTS_DIR).filter((file) => file.endsWith(".txt"));

  it("are all named <name>.v<version>.txt", () => {
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) expect(file).toMatch(FILE);
  });

  it.each(files)("%s matches its snapshot", (file) => {
    const [, name, version] = FILE.exec(file)!;
    expect(loadPrompt(name!, Number(version)).text).toMatchSnapshot();
  });
});

describe("generation requests", () => {
  const item = {
    id: "perimeter",
    label: "Perimeter of a square",
    sourceQuote: "A square has four equal sides.",
    source: { fileName: "geometry.pdf", pages: [3] },
  };

  it("send the short-answer prompt file as the system prompt", async () => {
    const llm = new FakeLlm(["not json", "still not json"]);
    await expect(generateShortAnswer(llm, [item])).rejects.toThrow();
    expect(llm.requests[0]!.system).toBe(loadPrompt("short-answer", 1).text);
  });

  it("send the text-lesson and short-answer prompt files for a lesson", () => {
    const map: CourseMap = { items: [item], edges: [], learnTogether: [] };
    const prepared = prepareTextLesson(map, item.id);
    expect(prepared.lesson.system).toBe(loadPrompt("text-lesson", 1).text);
    expect(prepared.check.system).toBe(loadPrompt("short-answer", 1).text);
  });
});

describe("loadPrompt", () => {
  const dir = mkdtempSync(join(tmpdir(), "prompts-"));
  writeFileSync(join(dir, "crlf.v1.txt"), "line one\r\nline two\r\n");
  writeFileSync(join(dir, "blank.v1.txt"), "\n");

  it("drops the final newline and normalises line endings", () => {
    expect(loadPrompt("crlf", 1, dir)).toEqual({
      name: "crlf",
      version: 1,
      text: "line one\nline two",
    });
  });

  it("rejects bad names, bad versions, missing and empty files", () => {
    expect(() => loadPrompt("../crlf", 1, dir)).toThrow(/Invalid prompt name/);
    expect(() => loadPrompt("crlf", 0, dir)).toThrow(/Invalid prompt version/);
    expect(() => loadPrompt("crlf", 1.5, dir)).toThrow(/Invalid prompt version/);
    expect(() => loadPrompt("crlf", 2, dir)).toThrow(/ENOENT/);
    expect(() => loadPrompt("blank", 1, dir)).toThrow(/empty/);
  });
});
