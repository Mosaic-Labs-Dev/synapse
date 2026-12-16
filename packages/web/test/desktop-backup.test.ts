import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import {
  FakeLlm,
  emptyStudentData,
  JsonFileStore,
  loadTunables,
  openDatabase,
  openPractice,
  practiceSnapshot,
} from "@synapse/core";

const script = new URL("../../../scripts/desktop/backup.mjs", import.meta.url);

it("opens a real backup with the previous mark and the next pending lesson, without an API call", async () => {
  const { backupStudy } = await import(script.href);
  const home = await mkdtemp(join(tmpdir(), "vanilla-backup-"));
  const userData = join(home, "profile");
  const folder = join(userData, "study");
  const source = new JsonFileStore(folder);
  const course = emptyStudentData("dev");
  course.map.items.push({
    id: "seed",
    label: "Germination",
    source: { fileName: "lecture.txt", pages: [1] },
    sourceQuote: "A seed needs water to germinate.",
  });
  const tunables = await loadTunables();
  const llm = new FakeLlm([
    JSON.stringify({
      target: 0,
      kind: "worded",
      prompt: "What do you need to add to dry seeds for germination?",
      difficulty: 0,
      marks: 1,
      criteria: "Accept water.",
    }),
    JSON.stringify({
      parts: [{ itemId: "target", score: 0, markingConfidence: 1, feedback: "Seeds need water." }],
    }),
    JSON.stringify({ target: 0, kind: "text", prompt: "Water uptake helps a seed begin to grow." }),
  ]);
  try {
    await writeFile(join(home, ".env"), "SYNAPSE_LLM_PROVIDER=openai\n");
    await mkdir(folder, { recursive: true, mode: 0o700 });
    await source.save(course);
    const expected = practiceSnapshot((await source.load("dev"))!);
    async function study() {
      const db = openDatabase(join(folder, "synapse.db"));
      try {
        const study = await openPractice(db, llm, tunables, () => source.load("dev"), expected);
        const test = await study.guided("Test me", undefined, true);
        if (!("token" in test.view)) throw Error("No assessment");
        const grade = await study.submit(test.view.token, "Sand", 200);
        const lesson = await study.guided("", undefined, true);
        if (!("continuation" in lesson)) throw Error("No lesson");
        return { lesson, grade, token: test.view.token };
      } finally {
        db.close();
      }
    }
    const { lesson, grade, token } = await study();
    const copy = await backupStudy({ root: home, userData, home }, () => true);
    expect(await readdir(copy)).not.toContain(".env");
    const restored = new JsonFileStore(copy);
    expect(await restored.load("dev")).toEqual(course);
    const reopened = openDatabase(join(copy, "synapse.db"));
    const offline = new FakeLlm();
    try {
      const study = await openPractice(
        reopened,
        offline,
        tunables,
        () => restored.load("dev"),
        expected,
      );
      expect(await study.guided("", undefined, true)).toEqual({
        ...lesson,
        usedInstruction: false,
      });
      expect(await study.submit(token, "Sand", 200)).toEqual(grade);
      expect(reopened.prepare("SELECT COUNT(*) AS n FROM answers").get()?.n).toBe(1);
      expect(offline.requests).toHaveLength(0);
    } finally {
      reopened.close();
    }
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});
