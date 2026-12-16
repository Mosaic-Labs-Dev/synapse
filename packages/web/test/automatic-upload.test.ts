import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import {
  FakeLlm,
  initialCourse,
  JsonFileStore,
  loadTunables,
  type ExtractedCourse,
} from "@synapse/core";
import { createApp } from "../src/app.js";

// Each source includes an explicit recall directive alongside a transferable
// skill. The model proposes cards even where the source kind forbids them.
const lecture = {
  kind: "lecture",
  header: "Lecture",
  fileName: "notes.txt",
  title: "Planets",
  section: "Orbital geometry",
  label: "Planet order",
  quote: "Memorise the nearest planet to the Sun: Mercury.",
  answer: "Mercury",
  example: "Which planet would be first in a scale model ordered by distance from the Sun?",
  skill: {
    label: "Solar eclipses",
    sourceQuote: "A solar eclipse occurs when the Moon blocks sunlight reaching Earth.",
    exampleQuestion: "How can the Moon hide the Sun from one city but leave another in daylight?",
  },
};
const supervision = {
  kind: "supervision",
  header: "Supervision",
  fileName: "workshop.txt",
  title: "Seasonal patterns",
  section: "Observing the Sun",
  label: "Cause of seasons",
  quote: "Memorise the main cause of the seasons: axial tilt.",
  answer: "axial tilt",
  example: "What would happen to seasonal differences on an Earth with no axial tilt?",
  skill: {
    label: "Solar eclipses",
    sourceQuote: "Sketch the alignment of Earth, Moon and Sun during a solar eclipse.",
    exampleQuestion:
      "Where should a small ball go between a lamp and a globe to model a solar eclipse?",
  },
};
const scheme = {
  kind: "mark-scheme",
  header: "Mark scheme",
  fileName: "report.txt",
  title: "Lunar observations",
  section: "Changing illumination",
  label: "Moon phases",
  quote: "Memorise the cause of lunar phases: changing views of the sunlit hemisphere.",
  answer: "changing views of the sunlit hemisphere",
  example: "Why does a crescent Moon look different a week later?",
  skill: {
    label: "Distinguish shadow from phase",
    sourceQuote:
      "A complete explanation distinguishes the unlit half of the Moon from the shadow of Earth.",
    exampleQuestion: "Is Earth's shadow responsible for a half Moon? Explain your reasoning.",
  },
};
const paper = {
  kind: "past-paper",
  fileName: "exam.txt",
  title: "Astronomy",
  quote: "Which planet has the innermost orbit?",
};

async function upload(sources: (typeof lecture)[], withPaper = false) {
  const files: (typeof lecture | typeof paper)[] = withPaper ? [...sources, paper] : sources;
  const replies = [
    ...files.map(({ kind, title }) => ({
      kind,
      title,
      description: title,
      year: kind === "past-paper" || kind === "mark-scheme" ? 2025 : null,
      number: kind === "lecture" || kind === "supervision" ? 1 : null,
      numberEnd: null,
      confidence: 1,
      reason: "Document heading",
    })),
    ...sources.map((source) => ({
      sections: [{ title: source.section, firstPage: 1, lastPage: 1 }],
      items: [
        {
          slug: "idea",
          label: source.label,
          sourceQuote: source.quote,
          exampleQuestion: source.example,
          recall: { kind: "fact", answer: source.answer },
        },
        { slug: "skill", ...source.skill },
      ].map((item) => ({
        ...item,
        section: 0,
        subtopic: source.section,
        pages: [1],
        topicId: null,
      })),
    })),
    ...sources.map(() => ({ links: [] })),
    {
      courseTitle: "Astronomy",
      topics: sources.map((source, index) => ({
        index,
        title: "Skywatching",
        summary: source.label,
      })),
    },
    ...(withPaper
      ? [
          {
            sections: [{ name: "A", choose: null, questionNumbers: ["1"] }],
            questions: [
              { number: "1", share: 1, parts: [{ label: "", text: paper.quote, marks: null }] },
            ],
          },
          { parts: [{ partId: "Q1", primary: ["notes-txt-idea"], secondary: [] }] },
        ]
      : []),
  ];
  const llm = new FakeLlm(replies.map((reply) => JSON.stringify(reply)));
  const embed = vi.fn(async () => {
    throw new Error("Private local failure");
  });
  const dir = await mkdtemp(join(tmpdir(), "automatic-upload-"));
  try {
    const app = createApp({
      llm,
      store: new JsonFileStore(dir),
      tunables: await loadTunables(),
      upload: { writer: initialCourse(dir, "dev"), embedder: { embed } },
    });
    const data = new FormData();
    data.set("automatic", "yes");
    for (const file of files) {
      const skill = "skill" in file ? file.skill.sourceQuote : "";
      data.append("files", new Blob([file.title, "\n", file.quote, "\n", skill]), file.fileName);
    }
    const response = await app.request("/api/upload/course", {
      method: "POST",
      headers: { Origin: "http://localhost" },
      body: data,
    });
    expect(response.status).toBe(200);
    const reader = response.body!.getReader();
    const headings: string[] = [];
    const progress: number[] = [];
    let warnings: string[] | undefined;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const text = new TextDecoder().decode(value);
      expect(text).not.toContain("Private local failure");
      for (const source of sources) expect(text).not.toContain(source.quote);
      const event = JSON.parse(text);
      expect(event.review).toBeUndefined();
      expect(event.choices).toBeUndefined();
      expect(event.error).toBeUndefined();
      if (event.progress === "items") {
        expect(event.total).toBe(sources.length);
        progress.push(event.completed);
      }
      if (event.overview) headings.push(...event.overview);
      if (event.done) warnings = event.warnings;
    }
    expect(warnings).toBeDefined();
    expect(progress).toEqual(sources.map((_, index) => index + 1));
    expect(llm.requests).toHaveLength(replies.length);
    const saved = JSON.parse(await readFile(join(dir, "dev.json"), "utf8")) as {
      map: ExtractedCourse["map"];
      extraction: Omit<ExtractedCourse, "map">;
    };
    const { map, extraction } = saved;
    expect(extraction.syllabus.source).toBe("inferred");
    expect(extraction.files.map(({ kind }) => kind)).toEqual(files.map(({ kind }) => kind));
    for (const source of sources) {
      const { fileName, header, label, quote, example } = source;
      expect(
        llm.requests.some((r) => r.messages[0]!.content.includes(header + " file: " + fileName)),
      ).toBe(true);
      const item = map.items.find((i) => i.label === label);
      expect(item).toMatchObject({
        source: { fileName, pages: [1] },
        sourceQuote: quote,
        exampleQuestion: example,
        topicId: "skywatching",
      });
      if (source === lecture) expect(item?.recall?.answer).toBe(source.answer);
      else {
        expect(item).not.toHaveProperty("recall");
        expect(headings).not.toContain(source.title);
        expect(headings).not.toContain(source.section);
      }
    }
    return { map, extraction, embed, headings, warnings };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

it.each([supervision, scheme])(
  "infers a course from a single $kind without a file review",
  async (source) => {
    const { map, extraction, embed, warnings } = await upload([source]);
    expect(embed).not.toHaveBeenCalled();
    expect(warnings).toEqual([]);
    expect(map.items).toHaveLength(2);
    expect(map.items).toContainEqual(expect.objectContaining(source.skill));
    expect(extraction.papers).toEqual([]);
  },
);

it("falls back to labels and counts only the real exam alongside the matching year's scheme", async () => {
  const { map, extraction, embed, headings, warnings } = await upload(
    [lecture, supervision, scheme],
    true,
  );
  expect(embed).toHaveBeenCalledTimes(1);
  expect(warnings).toEqual(["Similar topics with different names may repeat."]);
  expect(headings).toContain(lecture.section);
  expect(map.items).toHaveLength(5);
  expect(extraction.merges).toMatchObject([{ pass: "exact-label", merged: supervision.skill }]);
  expect(extraction.papers).toHaveLength(1);
  expect(extraction.papers[0]?.fileName).toBe(paper.fileName);
  expect(extraction.papers[0]?.itemShares).toEqual({ "notes-txt-idea": 1 });
});
