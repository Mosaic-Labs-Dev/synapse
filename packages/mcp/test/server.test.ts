import { describe, expect, it, onTestFinished, vi } from "vitest";
import { createMcpHandler } from "@modelcontextprotocol/server";
import {
  emptyStudentData,
  exportLearner,
  importLearner,
  utcNow,
  uuidv7,
  loadTunables,
  MemoryStore,
  openDatabase,
  type StudentData,
  TutorLog,
} from "@vanilla/core";
import { statusSummary } from "@vanilla/ui";
import { inlineTokenCss } from "@vanilla/ui/inline";
import { createServer } from "../src/server.js";

/** Sends one JSON-RPC request to the handler and returns its result. */
async function call(
  handler: ReturnType<typeof createMcpHandler>,
  method: string,
  params: object = {},
) {
  const response = await handler.fetch(
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2025-06-18",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  );
  const text = await response.text();
  // Responses may come as a server-sent event; take the JSON from its data line.
  const json = text.startsWith("{")
    ? text
    : text
        .split("\n")
        .find((l) => l.startsWith("data:"))!
        .slice(5);
  return JSON.parse(json).result;
}

/** A synthetic student with distinct counts: 3 items, 2 links, 1 queued question. */
function seededStudent(studentId: string): StudentData {
  const data = emptyStudentData(studentId);
  data.map.items = ["a", "b", "c"].map((id) => ({ id, label: `Item ${id}` }));
  data.map.edges = [
    { from: "a", to: "b", confidence: 1, source: "stated" },
    { from: "b", to: "c", confidence: 1, source: "inferred" },
  ];
  data.queue = [
    {
      id: "q1",
      version: 1,
      format: "free-text",
      answerType: "text",
      prompt: "Explain b.",
      itemIds: ["b"],
      rubric: [{ itemId: "b", marks: 1, criteria: "Explains b." }],
      difficulty: null,
      createdAt: "2026-12-16T00:00:00.000Z",
    },
  ];
  return data;
}

async function setup() {
  const db = openDatabase(":memory:");
  const tutorLog = new TutorLog(db);
  const deps = { store: new MemoryStore(), tunables: await loadTunables(), tutorLog };
  const handler = createMcpHandler(() => createServer(deps));
  const tool = (name: string, args: object = {}) =>
    call(handler, "tools/call", { name, arguments: args });
  return { db, deps, handler, tool, learner: tutorLog.localLearner() };
}

// UUIDv7 has millisecond resolution. Keep consecutive turns in this scenario
// distinct so the tests exercise format matching independently of timestamp ties.
async function successiveTurns() {
  const { db, tool } = await setup();
  vi.useFakeTimers({ toFake: ["Date"] });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  return {
    db,
    tool(name: string, args: object) {
      vi.advanceTimersByTime(1);
      return tool(name, args);
    },
  };
}

function recordedAnswers(db: ReturnType<typeof openDatabase>) {
  return db
    .prepare(
      `SELECT q.format, a.response FROM answers a
       JOIN questions q ON q.id = a.question_id ORDER BY a.id`,
    )
    .all();
}

const written = {
  version: 1,
  format: "free-text",
  answerType: "text",
  prompt: "What is the SI unit of resistance?",
  itemIds: ["resistance-unit"],
  rubric: [{ itemId: "resistance-unit", criteria: "Names the ohm", marks: 1 }],
};
const choice = {
  ...written,
  format: "multiple-choice",
  answerType: "single-choice",
  options: ["Ampere", "Ohm"],
  correctOption: 1,
};
const displayed = written.prompt + "\n1. Ampere\n2. Ohm";

describe("MCP server", () => {
  it("lists the tutor tools and the status tool, with no screen", async () => {
    const { handler } = await setup();
    const { tools } = await call(handler, "tools/list");
    expect(tools.map((t: { name: string }) => t.name).sort()).toEqual([
      "ask_question",
      "get_learner_record",
      "record_answer",
      "save_learner_note",
      "vanilla_status",
    ]);
    for (const t of tools) expect(t._meta?.ui).toBeUndefined();
  });

  it("offers plain text and every structured format to either question tool", async () => {
    const { handler } = await setup();
    const { tools } = await call(handler, "tools/list");
    for (const name of ["ask_question", "record_answer"]) {
      const tool = tools.find((t: { name: string }) => t.name === name);
      expect(tool.inputSchema.properties.question.description).toMatch(
        /clients may show tool arguments/i,
      );
      expect(tool.inputSchema.properties.question.description).toMatch(
        /rubric, correctOption or expectedLatex/,
      );
      if (name === "record_answer")
        expect(tool.description).toMatch(/full text including any choices/);
      expect(tool.inputSchema.properties.question.anyOf).toMatchObject([
        { type: "string" },
        {
          oneOf: [
            { properties: { version: { const: 1 }, answerType: { const: "text" } } },
            {
              properties: {
                version: { const: 1 },
                answerType: { const: "expression" },
                expectedLatex: { type: "string" },
              },
            },
            {
              properties: {
                version: { const: 1 },
                answerType: { const: "numerical" },
                rubric: { items: { properties: { numerical: { properties: { source: {} } } } } },
              },
            },
            { properties: { version: { const: 1 }, answerType: { const: "single-choice" } } },
          ],
        },
      ]);
    }
  });

  it("tells the chat model to use the tutor tools", async () => {
    const { handler } = await setup();
    const init = await call(handler, "initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test", version: "1" },
    });
    expect(init.instructions).toMatch(/plain text.*hide the answer key/i);
    expect(init.instructions).toMatch(/instead of searching memory/);
  });

  it("returns the question as text to show", async () => {
    const { tool } = await setup();
    const result = await tool("ask_question", { question: "What does a diode do?" });
    expect(result.content[0].text).toContain("What does a diode do?");
  });

  it("shows and records the choices without the answer key, tags or rubric", async () => {
    const { db, tool } = await setup();
    const result = await tool("ask_question", { question: choice });
    expect(result.structuredContent).toStrictEqual({ question: displayed });
    expect(result.content[0].text).toContain(displayed);
    expect(JSON.stringify(result)).not.toMatch(
      /correctOption|rubric|resistance-unit|Names the ohm/,
    );

    await tool("record_answer", { question: choice, answer: "second" });
    const record = (await tool("get_learner_record")).content[0].text;
    expect(JSON.parse(record).answers).toMatchObject([{ question: displayed, answer: "second" }]);
    expect(record).not.toMatch(/correctOption|rubric|resistance-unit|Names the ohm/);
    expect(db.prepare("SELECT format, prompt FROM questions").all()).toEqual([
      { format: "multiple-choice", prompt: displayed },
    ]);
  });

  it("omits an expression key from the prompt, response and history", async () => {
    const { db, tool } = await setup();
    const question = {
      ...written,
      answerType: "expression",
      prompt: "Write the area of a square of side x.",
      itemIds: ["area"],
      rubric: [{ itemId: "area", criteria: "Square the side", marks: 1 }],
      expectedLatex: "x^{2}",
    };
    const result = await tool("ask_question", { question });
    expect(result.structuredContent).toStrictEqual({ question: question.prompt });
    await tool("record_answer", { question, answer: "x" });
    const record = await tool("get_learner_record");
    expect(JSON.parse(record.content[0].text).answers).toMatchObject([
      { question: question.prompt, answer: "x" },
    ]);
    expect(JSON.stringify([result, record])).not.toMatch(/expectedLatex|x\^\{2\}|Square the side/);
    expect(db.prepare("SELECT format, prompt FROM questions").all()).toEqual([
      { format: "free-text", prompt: question.prompt },
    ]);
  });

  it("accepts a numerical spec and omits its rules from the prompt, response and history", async () => {
    const { db, tool } = await setup();
    const question = {
      ...written,
      answerType: "numerical",
      prompt: "A 2 ohm resistor carries 3 A. Find the voltage across it.",
      itemIds: ["ohms-law"],
      rubric: [
        {
          itemId: "ohms-law",
          criteria: "Multiplies current by resistance",
          marks: 1,
          numerical: {
            source: "Derived: 3 A × 2 ohm",
            value: { equals: "6" },
            precision: null,
            unit: { kind: "required", symbol: "V", conversions: [], acceptSiPrefixes: true },
          },
        },
      ],
    };
    const result = await tool("ask_question", { question });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toStrictEqual({ question: question.prompt });
    await tool("record_answer", { question, answer: "6 V" });
    const record = await tool("get_learner_record");
    expect(JSON.parse(record.content[0].text).answers).toMatchObject([
      { question: question.prompt, answer: "6 V" },
    ]);
    expect(JSON.stringify([result, record])).not.toMatch(/numerical"|Derived|Multiplies/);
    expect(db.prepare("SELECT format, prompt FROM questions").all()).toEqual([
      { format: "free-text", prompt: question.prompt },
    ]);
  });

  it("marks a multiple-choice pick in code and records its misconception (#744)", async () => {
    const { db, tool } = await setup();
    const labelled = { ...choice, misconceptions: ["Names the unit of current", null] };
    await tool("ask_question", { question: displayed });
    const result = await tool("record_answer", {
      question: labelled,
      answer: "Ampere",
      selectedOption: 0,
    });
    expect(result.content[0].text).toMatch(/marked in code/);
    expect(result.content[0].text).toMatch(/Likely misconception: Names the unit of current/);
    expect(result.structuredContent).toMatchObject({
      marked: true,
      parts: [{ itemId: "resistance-unit", score: 0, misconception: "Names the unit of current" }],
    });
    expect(
      db
        .prepare(
          `SELECT q.format, a.response, a.marks, p.misconception FROM answer_part_marks p
           JOIN answers a ON a.id = p.answer_id JOIN questions q ON q.id = a.question_id`,
        )
        .all(),
    ).toEqual([
      {
        format: "multiple-choice",
        response: "Ampere",
        marks: 0,
        misconception: "Names the unit of current",
      },
    ]);
    const retry = await tool("record_answer", {
      question: labelled,
      answer: "Ampere",
      selectedOption: 0,
    });
    expect(retry.content[0].text).toBe("Already saved.");
  });

  it("marks a numerical answer in code, or saves it for the model to mark", async () => {
    const { db, tool } = await setup();
    const question = {
      ...written,
      answerType: "numerical",
      prompt: "A 2 ohm resistor carries 3 A. Find the voltage across it.",
      itemIds: ["ohms-law"],
      rubric: [{ itemId: "ohms-law", criteria: "Multiplies current by resistance", marks: 1 }],
    };
    const rule = {
      source: "Derived: 3 A × 2 ohm",
      value: { equals: "6" },
      precision: null,
      unit: { kind: "required", symbol: "V", conversions: [], acceptSiPrefixes: true },
    };
    await tool("ask_question", { question: question.prompt });
    const unruled = await tool("record_answer", { question, answer: "6 V" });
    expect(unruled.content[0].text).toMatch(/^Answer saved\. Code could not mark it .*yourself/);
    expect(unruled.structuredContent).toBeUndefined();

    await tool("ask_question", { question: question.prompt + " Give a unit." });
    const ruled = {
      ...question,
      prompt: question.prompt + " Give a unit.",
      rubric: [{ ...question.rubric[0]!, numerical: rule }],
    };
    const marked = await tool("record_answer", { question: ruled, answer: "6000 mV" });
    expect(marked.structuredContent).toMatchObject({ marked: true, parts: [{ score: 1 }] });
    expect(db.prepare("SELECT response, marks FROM answers ORDER BY id").all()).toEqual([
      { response: "6 V", marks: null },
      { response: "6000 mV", marks: 1 },
    ]);
  });

  it("asks question writers for misconception labels and code marking", async () => {
    const { handler } = await setup();
    const init = await call(handler, "initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test", version: "1" },
    });
    expect(init.instructions).toMatch(/misconceptions array with one entry per option/);
    expect(init.instructions).toMatch(/record_answer with the question object/);
    const { tools } = await call(handler, "tools/list");
    const record = tools.find((t: { name: string }) => t.name === "record_answer");
    expect(record.inputSchema.properties.selectedOption).toMatchObject({ type: "integer" });
  });

  it("uses the same plain prompt when continuing from a free-text spec", async () => {
    const { deps, tool, learner } = await setup();
    const result = await tool("ask_question", { question: written });
    expect(result.structuredContent).toStrictEqual({ question: written.prompt });
    await tool("ask_question", { question: "What is its symbol?", previousAnswer: "Ohm" });
    expect(deps.tutorLog.answers(learner)).toMatchObject([
      { question: written.prompt, answer: "Ohm" },
    ]);
  });

  it("records the format when a structured answer arrives without a previous ask", async () => {
    const { db, tool } = await setup();
    await tool("record_answer", { question: choice, answer: "second" });
    expect(db.prepare("SELECT format, prompt FROM questions").all()).toEqual([
      { format: "multiple-choice", prompt: displayed },
    ]);
  });

  it.each([displayed, { ...written, prompt: displayed }])(
    "distinguishes structured formats when the first prompt looks identical %o",
    async (first) => {
      const { db, tool } = await successiveTurns();
      await tool("record_answer", { question: first, answer: "2" });
      const second = await tool("record_answer", { question: choice, answer: "2" });
      expect(second.content[0].text).toBe("Answer saved.");
      const retry = await tool("record_answer", { question: choice, answer: "2" });
      expect(retry.content[0].text).toBe("Already saved.");
      await tool("record_answer", { question: { ...written, prompt: displayed }, answer: "Ohm" });
      expect(recordedAnswers(db)).toEqual([
        { format: "free-text", response: "2" },
        { format: "multiple-choice", response: "2" },
        { format: "free-text", response: "Ohm" },
      ]);
      expect(db.prepare("SELECT id FROM questions").all()).toHaveLength(2);
    },
  );

  it("matches plain replies and previousAnswer to the latest displayed question", async () => {
    const { db, tool } = await successiveTurns();
    await tool("ask_question", { question: displayed });
    await tool("ask_question", { question: choice });
    await tool("record_answer", { question: displayed, answer: "2" });
    await tool("ask_question", { question: "What is its symbol?", previousAnswer: "Ohm" });
    expect(recordedAnswers(db)).toEqual([
      { format: "multiple-choice", response: "2" },
      { format: "multiple-choice", response: "Ohm" },
    ]);
  });

  it.each([choice, { ...choice, correctOption: 9 }, { rubric: "Names the ohm" }])(
    "rejects a JSON object in the plain string path before display or storage %o",
    async (payload) => {
      const { db, tool } = await setup();
      await tool("ask_question", { question: "First?" });
      const question = "  " + JSON.stringify(payload) + "\n";
      const ask = await tool("ask_question", { question, previousAnswer: "2", note: "note" });
      const answer = await tool("record_answer", { question, answer: "2" });
      for (const result of [ask, answer]) {
        expect(result.isError).toBe(true);
        expect(result.content[0].text).toMatch(/JSON/);
        expect(JSON.stringify(result)).not.toMatch(/correctOption|Names the ohm|resistance-unit/);
      }
      expect(db.prepare("SELECT prompt FROM questions").all()).toEqual([{ prompt: "First?" }]);
      expect((await tool("get_learner_record")).content[0].text).toMatch(/new learner/);
    },
  );

  const serialized = JSON.stringify(choice);
  it.each([
    { kind: "fence", question: "```json\n" + serialized + "\n```" },
    { kind: "array", question: JSON.stringify([written]) },
    { kind: "twice encoded", question: JSON.stringify(serialized) },
    { kind: "prose", question: `Here is the question: ${serialized} Go ahead.` },
    { kind: "truncated", question: serialized.slice(0, -1) },
    { kind: "single quoted", question: "Show {'rubric': 'Names the ohm'}" },
    { kind: "bare field", question: "Show {correctOption: 1}" },
    { kind: "quoted expression key", question: 'Show {"expectedLatex":"x^2"}' },
    { kind: "bare expression key", question: "Show {expectedLatex: x^2}" },
    { kind: "escaped name", question: String.raw`Show [{"\u0072ubric": "Names the ohm"}]` },
    { kind: "programming example with a reserved name", question: 'Read {"rubric": null}' },
    { kind: "malformed nested key", question: 'Key: {"correctOption": 1,' },
    { kind: "structured stem", question: { ...written, prompt: serialized } },
    { kind: "structured option", question: { ...choice, options: ["Ampere", serialized] } },
  ])("rejects a wrapped marking field ($kind) before either tool writes", async ({ question }) => {
    const { db, tool } = await setup();
    await tool("ask_question", { question: "First?" });
    const ask = await tool("ask_question", { question, previousAnswer: "2", note: "note" });
    const answer = await tool("record_answer", { question, answer: "2" });
    for (const result of [ask, answer]) {
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toMatch(/JSON/);
      expect(result.structuredContent).toBeUndefined();
      expect(JSON.stringify(result)).not.toMatch(
        /correctOption|rubric|Names the ohm|resistance-unit|expectedLatex|x\^2/,
      );
    }
    expect(db.prepare("SELECT prompt FROM questions").all()).toEqual([{ prompt: "First?" }]);
    expect((await tool("get_learner_record")).content[0].text).toMatch(/new learner/);
  });

  it.each([
    'Parse the examples:\n```json\n[{"prompt":"x","options":["rubric"]}]\n```',
    'What does {"rubrics":[],"correctOptionCount":1} mean?',
    "Which is the correctOption variable?\n1. index\n2. text",
    "Explain this rubric: report the unit and the quantity.",
    "Question: give an example, rubric: include the unit.",
    String.raw`Write a JSON string with an escaped quote and a newline (\n).`,
  ])("retains ordinary examples in the display and history: %s", async (question) => {
    const { tool } = await setup();
    const ask = await tool("ask_question", { question });
    expect(ask.structuredContent).toEqual({ question });
    expect(ask.content[0].text).toContain(question);
    await tool("record_answer", { question, answer: "My answer" });
    const record = (await tool("get_learner_record")).content[0].text;
    expect(JSON.parse(record).answers).toMatchObject([{ question, answer: "My answer" }]);
  });

  it("keeps literal braces and JSON examples in ordinary prompts", async () => {
    const { tool } = await setup();
    for (const question of ["{1, 2} is a subset of which set?", 'What is the key in {"x":1}?']) {
      const result = await tool("ask_question", { question });
      expect(result.structuredContent).toEqual({ question });
    }
  });

  it.each([
    { field: "itemIds", change: { itemIds: undefined } },
    { field: "prompt", change: { prompt: undefined } },
    { field: "format", change: { format: undefined } },
    { field: "options", change: { options: undefined } },
    {
      field: "rubric.0.marks",
      change: { rubric: [{ itemId: "resistance-unit", criteria: "Names the ohm" }] },
    },
  ])("identifies missing $field without exposing inputs", async ({ field, change }) => {
    const { tool } = await setup();
    const question = { ...choice, ...change };
    for (const result of [
      await tool("ask_question", { question }),
      await tool("record_answer", { question, answer: "2" }),
    ]) {
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain(field);
      expect(JSON.stringify(result)).not.toMatch(/Names the ohm|resistance-unit/);
    }
  });

  it.each([false, true])(
    "links a plain stem to the latest choice question (older free text %s)",
    async (older) => {
      const { db, tool } = await successiveTurns();
      if (older) await tool("ask_question", { question: written });
      await tool("ask_question", { question: choice });
      await tool("record_answer", { question: choice.prompt, answer: "2" });
      const retry = await tool("record_answer", { question: displayed, answer: "2" });
      expect(retry.content[0].text).toBe("Already saved.");
      expect(recordedAnswers(db)).toEqual([{ format: "multiple-choice", response: "2" }]);
      expect(db.prepare("SELECT id FROM questions").all()).toHaveLength(older ? 2 : 1);
    },
  );

  it("requires the full plain question to match choices logged as free text", async () => {
    const { db, tool } = await successiveTurns();
    await tool("ask_question", { question: displayed });
    await tool("record_answer", { question: written.prompt, answer: "second" });
    await tool("record_answer", { question: displayed, answer: "Ohm" });
    expect(
      db
        .prepare(
          `SELECT q.prompt, q.format, a.response FROM answers a
           JOIN questions q ON q.id = a.question_id ORDER BY a.id`,
        )
        .all(),
    ).toEqual([
      { prompt: written.prompt, format: "free-text", response: "second" },
      { prompt: displayed, format: "free-text", response: "Ohm" },
    ]);
    expect(db.prepare("SELECT id FROM questions").all()).toHaveLength(2);
  });

  it("keeps prefixes and explicit free-text specs distinct from a displayed stem", async () => {
    const { db, tool } = await successiveTurns();
    await tool("ask_question", {
      question: { ...choice, prompt: "Which unit?\n1. Resistance\n2. Current" },
    });
    await tool("record_answer", { question: "Which unit?", answer: "Metre" });
    await tool("ask_question", { question: choice });
    await tool("record_answer", { question: written, answer: "Ohm" });
    expect(recordedAnswers(db)).toEqual([
      { format: "free-text", response: "Metre" },
      { format: "free-text", response: "Ohm" },
    ]);
  });

  it.each([{ version: 2 }, { correctOption: 2 }, { rubric: [] }])(
    "rejects a malformed spec before writing to the learner record %o",
    async (change) => {
      const { deps, tool, learner } = await setup();
      await tool("ask_question", { question: "First question" });
      const question = { ...choice, ...change };
      const ask = await tool("ask_question", { question, previousAnswer: "first", note: "note" });
      const save = await tool("record_answer", { question, answer: "second" });
      expect(ask.isError).toBe(true);
      expect(save.isError).toBe(true);
      expect(deps.tutorLog.lastQuestion(learner)?.prompt).toBe("First question");
      expect(deps.tutorLog.answers(learner)).toEqual([]);
      expect(deps.tutorLog.notes(learner)).toEqual([]);
    },
  );

  it("saves the previous answer and a note when the next question is asked", async () => {
    const { deps, tool, learner } = await setup();
    await tool("ask_question", { question: "What does a diode do?" });
    await tool("ask_question", {
      question: "What is a rectifier?",
      previousAnswer: "Lets current flow one way",
      note: "Knows the diode's basic job.",
    });
    expect(deps.tutorLog.answers(learner)).toMatchObject([
      { question: "What does a diode do?", answer: "Lets current flow one way" },
    ]);
    expect(deps.tutorLog.notes(learner)).toMatchObject([{ note: "Knows the diode's basic job." }]);

    // record_answer with the same answer doesn't save it twice.
    const again = await tool("record_answer", {
      question: "What does a diode do?",
      answer: "Lets current flow one way",
    });
    expect(deps.tutorLog.answers(learner)).toHaveLength(1);
    expect(again.content[0].text).toBe("Already saved.");
  });

  it("reads the record back", async () => {
    const { tool } = await setup();
    expect((await tool("get_learner_record")).content[0].text).toMatch(/new learner/);
    await tool("record_answer", { question: "What is RMS?", answer: "Root mean square" });
    await tool("save_learner_note", { note: "Knows the RMS definition." });
    const text = (await tool("get_learner_record")).content[0].text;
    expect(text).toContain("Root mean square");
    expect(text).toContain("Knows the RMS definition.");
  });

  it("lists the stylesheet and sends its assets only on an explicit resource read", async () => {
    const { handler } = await setup();
    const uri = "vanilla://ui/tokens.css";
    const listing = await call(handler, "resources/list");
    expect(listing.resources).toContainEqual(
      expect.objectContaining({ uri, mimeType: "text/css" }),
    );
    expect(JSON.stringify(listing)).not.toContain("base64,");
    const result = await call(handler, "resources/read", { uri });
    expect(result.contents).toEqual([{ uri, mimeType: "text/css", text: inlineTokenCss() }]);
  });

  it("reports status from core", async () => {
    const { deps, tool } = await setup();
    const result = await tool("vanilla_status");
    expect(result.structuredContent).toMatchObject({
      items: 0,
      edges: 0,
      queuedQuestions: 0,
      tunables: deps.tunables.ids().length,
    });
    expect(result.content).toEqual([
      { type: "text", text: JSON.stringify(result.structuredContent) },
      { type: "text", text: statusSummary(result.structuredContent) },
    ]);
  });

  it("reports distinct item, link and queue counts in the right places", async () => {
    const { deps, tool } = await setup();
    // The chat server keeps one local student in the JSON store.
    await deps.store.save(seededStudent("local"));
    const result = await tool("vanilla_status");
    const status = { items: 3, edges: 2, queuedQuestions: 1, tunables: deps.tunables.ids().length };
    expect(result.structuredContent).toEqual(status);
    expect(JSON.parse(result.content[0].text)).toEqual(status);
    const summary = result.content[1].text;
    expect(summary).toContain("The map has 3 items and 2 links.");
    expect(summary).toContain("The queue holds 1 question.");
    for (const swapped of [
      { ...status, items: status.edges, edges: status.items },
      { ...status, items: status.queuedQuestions, queuedQuestions: status.items },
      { ...status, edges: status.queuedQuestions, queuedQuestions: status.edges },
    ]) {
      expect(summary).not.toBe(statusSummary(swapped));
    }
  });
});

describe("ask_question request identity", () => {
  it("explains request ID lifetime and the stale replay exception", async () => {
    const { handler } = await setup();
    const { tools } = await call(handler, "tools/list");
    const ask = tools.find((t: { name: string }) => t.name === "ask_question");
    const help = ask.inputSchema.properties.requestId.description;
    expect(help).toMatch(/unique across chats/i);
    expect(help).toMatch(/do not expire/i);
    expect(help).toMatch(/identical retry/i);
    expect(ask.description).toMatch(/do not show.*stale/i);
  });

  it("replays the original display without reassigning an answer, even after another turn", async () => {
    const { db, tool } = await successiveTurns();
    const first = { requestId: "start", question: "First?" };
    await tool("ask_question", first);
    await tool("ask_question", first);
    const next = {
      requestId: "second",
      question: choice,
      previousAnswer: "First answer",
      note: "first note",
    };
    const result = await tool("ask_question", next);
    expect(result.structuredContent).toEqual({ question: displayed });
    expect(await tool("ask_question", next)).toEqual(result);
    await tool("ask_question", { requestId: "third", question: "Third?" });
    const replay = await tool("ask_question", next);
    expect(replay.structuredContent).toEqual({ question: displayed, stale: true });
    const text = replay.content[0].text;
    expect(text).toContain(displayed);
    expect(text).toMatch(/no longer the latest/i);
    expect(text).toMatch(/do not show/i);
    expect(text).toMatch(/unsaved answer.*learner/i);
    expect(text).toMatch(/fresh requestId.*without previousAnswer or note/i);
    expect(text).not.toMatch(/when they answer|with their answer as previousAnswer/i);
    expect(JSON.stringify(replay)).not.toMatch(
      /Third\?|First answer|first note|correctOption|rubric|resistance-unit|Names the ohm/,
    );
    expect(db.prepare("SELECT prompt FROM questions ORDER BY id").all()).toEqual([
      { prompt: "First?" },
      { prompt: displayed },
      { prompt: "Third?" },
    ]);
    expect(db.prepare("SELECT body FROM notes").all()).toEqual([{ body: "first note" }]);
    expect(
      db
        .prepare(
          "SELECT q.prompt, a.response FROM answers a JOIN questions q ON q.id = a.question_id",
        )
        .all(),
    ).toEqual([{ prompt: "First?", response: "First answer" }]);
    expect(db.prepare("SELECT id FROM chat_requests").all()).toHaveLength(3);
    db.close();
  });

  it("recognises a stale ID even when the latest question has the same text", async () => {
    const { db, tool } = await successiveTurns();
    const first = { requestId: "first", question: "2 + 2?" };
    const initial = await tool("ask_question", first);
    expect(await tool("ask_question", first)).toEqual(initial);
    await tool("ask_question", { question: first.question });
    const replay = await tool("ask_question", first);
    expect(replay.structuredContent).toEqual({ question: first.question, stale: true });
    expect(db.prepare("SELECT id FROM questions").all()).toHaveLength(2);
    expect(db.prepare("SELECT id FROM chat_requests").all()).toHaveLength(1);
    db.close();
  });

  it("allows real repetitions with equal answers and new IDs", async () => {
    const { db, tool } = await successiveTurns();
    const turn = { question: "Again?", previousAnswer: "yes", note: "repeated" };
    await tool("ask_question", { question: turn.question });
    for (const requestId of ["first", "second"]) {
      await tool("ask_question", { ...turn, requestId });
      await tool("ask_question", { ...turn, requestId });
    }
    const ids = db.prepare("SELECT id FROM questions ORDER BY id").all();
    expect(ids).toHaveLength(3);
    expect(db.prepare("SELECT question_id AS id FROM answers ORDER BY answers.id").all()).toEqual(
      ids.slice(0, 2),
    );
    expect(db.prepare("SELECT id FROM notes").all()).toHaveLength(2);
    expect(db.prepare("SELECT id FROM chat_requests").all()).toHaveLength(2);
    db.close();
  });

  it("rejects empty IDs and changes to the validated payload without echoing private fields", async () => {
    const { db, tool } = await successiveTurns();
    const turn = { requestId: "private-id", question: choice, note: "private-note" };
    const result = await tool("ask_question", turn);
    expect(result.structuredContent).toEqual({ question: displayed });
    for (const change of [
      { requestId: " " },
      { question: "Other?" },
      { question: { ...choice, correctOption: 0 } },
      { note: "changed" },
      { previousAnswer: "changed" },
    ]) {
      const error = await tool("ask_question", { ...turn, ...change });
      expect(error.isError).toBe(true);
      expect(JSON.stringify(error)).not.toMatch(/private-id|private-note|Names the ohm/);
      if (!("requestId" in change)) {
        expect(error.content[0].text).toMatch(/retry.*original inputs.*fresh ID.*new turn/i);
      }
    }
    expect(db.prepare("SELECT id FROM questions").all()).toHaveLength(1);
    expect(db.prepare("SELECT body FROM notes").all()).toEqual([{ body: turn.note }]);
    expect(db.prepare("SELECT id FROM answers").all()).toHaveLength(0);
    expect(await tool("ask_question", turn)).toEqual(result);
    expect(JSON.stringify(db.prepare("SELECT * FROM chat_requests").all())).not.toMatch(
      /private-id|private-note|Names the ohm/,
    );
    db.close();
  });
});

describe("study_next", () => {
  it("lists a self-contained MCP Apps resource linked from study_next", async () => {
    const { db, deps } = await setup();
    onTestFinished(() => db.close());
    const handler = createMcpHandler(() => createServer({ ...deps, db }));
    const uri = "ui://vanilla/question.html";
    const mimeType = "text/html;profile=mcp-app";
    const { resources } = await call(handler, "resources/list");
    expect(resources).toContainEqual(expect.objectContaining({ uri, mimeType }));
    const { tools } = await call(handler, "tools/list");
    expect(tools).toContainEqual(
      expect.objectContaining({
        name: "study_next",
        _meta: expect.objectContaining({ ui: { resourceUri: uri } }),
      }),
    );
    const { contents } = await call(handler, "resources/read", { uri });
    expect(contents[0]).toMatchObject({ uri, mimeType });
    expect(contents[0].text).toContain(inlineTokenCss());
    expect(contents[0].text).toContain("study_progress");
    expect(contents[0].text).not.toContain("<input");
  });

  async function studySetup() {
    const db = openDatabase(":memory:");
    const store = new MemoryStore();
    const data = emptyStudentData("dev");
    data.map.items = [
      {
        id: "area",
        label: "Area of a rectangle",
        sourceQuote: "The area of a rectangle is its length times its width.",
        source: { fileName: "L1.pdf", pages: [2] },
      },
    ];
    await store.save(data);
    const deps = { store, tunables: await loadTunables(), tutorLog: new TutorLog(db), db };
    const handler = createMcpHandler(() => createServer(deps));
    return (args: object = {}) =>
      call(handler, "tools/call", { name: "study_next", arguments: args });
  }

  it("returns a brief from the saved course and saves the chat model's mark", async () => {
    const study = await studySetup();
    const brief = await study();
    expect(brief.structuredContent).toMatchObject({ done: false, topic: "Area of a rectangle" });
    const next = await study({
      previous: {
        question: "Area of a 3 by 4 rectangle?",
        answer: "12",
        score: 1,
        markingConfidence: 0.9,
        feedback: "Right.",
      },
    });
    expect(next.structuredContent).toMatchObject({ done: false, topic: "Area of a rectangle" });
  });

  it("passes a suggestion to stop on in the tool text, and carries on when asked", async () => {
    const study = await studySetup();
    const answer = {
      previous: {
        question: "Area of a 3 by 4 rectangle?",
        answer: "12",
        score: 1,
        markingConfidence: 0.9,
        feedback: "Right.",
      },
    };
    vi.useFakeTimers({ toFake: ["Date"] });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    // Past the placement check, so the selector picks the question.
    await study({ endPlacement: true });
    vi.setSystemTime(Date.now() + 30_000);
    const quick = await study(answer);
    expect(quick.content[0].text).not.toContain("Suggest stopping");
    // An hour on the next answer: a break now gives more than carrying on.
    vi.setSystemTime(Date.now() + 60 * 60_000);
    const long = await study(answer);
    expect(long.content[0].text).toMatch(/Suggest stopping: .*break/u);
    expect(long.content[0].text).toContain("carryOn: true");
    expect(long.structuredContent.stopSuggestion).toMatchObject({ reason: "break" });
    // The learner keeps going: the same reason is not suggested again.
    vi.setSystemTime(Date.now() + 60_000);
    const kept = await study({ ...answer, carryOn: true });
    expect(kept.content[0].text).not.toContain("Suggest stopping");
    expect(kept.structuredContent).toMatchObject({ done: false, topic: "Area of a rectangle" });
  });

  it("marks a multiple-choice answer in code from the question object sent after it", async () => {
    const study = await studySetup();
    await study({ endPlacement: true });
    const next = await study({
      previous: {
        question: "Area of a 2 by 3 rectangle? (a) 5 (b) 6 (c) 10",
        answer: "(a) 5",
        score: 1,
        markingConfidence: 0.9,
        feedback: "Right.",
        spec: {
          version: 1,
          format: "multiple-choice",
          answerType: "single-choice",
          prompt: "Area of a 2 by 3 rectangle?",
          itemIds: ["area"],
          rubric: [{ itemId: "area", criteria: "Multiply the sides", marks: 1 }],
          options: ["5", "6", "10"],
          correctOption: 1,
          misconceptions: ["Adds the sides instead of multiplying", null, null],
        },
        selectedOption: 0,
      },
    });
    expect(next.content[0].text).toContain("Marked in code: 0%.");
    expect(next.content[0].text).toContain("Adds the sides instead of multiplying");
  });

  it("explains a mark sent with no question waiting", async () => {
    const study = await studySetup();
    const result = await study({ skipped: true });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain("No question is waiting");
  });
});

describe("set_exam_date and study_progress", () => {
  it("saves the date and reports it with each topic", async () => {
    const db = openDatabase(":memory:");
    const store = new MemoryStore();
    const data = emptyStudentData("dev");
    data.map.items = [
      {
        id: "area",
        label: "Area of a rectangle",
        sourceQuote: "The area of a rectangle is its length times its width.",
        source: { fileName: "L1.pdf", pages: [2] },
      },
    ];
    await store.save(data);
    const deps = { store, tunables: await loadTunables(), tutorLog: new TutorLog(db), db };
    const handler = createMcpHandler(() => createServer(deps));
    const tool = (name: string, args: object = {}) =>
      call(handler, "tools/call", { name, arguments: args });
    expect((await tool("set_exam_date", { date: "2027-06-01" })).content[0].text).toContain(
      "2027-06-01",
    );
    const progress = await tool("study_progress");
    expect(progress.content[0].text).toContain("Exam date: 2027-06-01");
    expect(progress.content[0].text).toContain("Area of a rectangle");
  });

  it("saves several named exams with their importance", async () => {
    const db = openDatabase(":memory:");
    const store = new MemoryStore();
    const data = emptyStudentData("dev");
    data.map.items = [
      {
        id: "area",
        label: "Area of a rectangle",
        sourceQuote: "The area of a rectangle is its length times its width.",
        source: { fileName: "L1.pdf", pages: [2] },
      },
    ];
    await store.save(data);
    const deps = { store, tunables: await loadTunables(), tutorLog: new TutorLog(db), db };
    const handler = createMcpHandler(() => createServer(deps));
    const tool = (name: string, args: object = {}) =>
      call(handler, "tools/call", { name, arguments: args });
    expect(
      (await tool("set_exam_date", { date: "2027-06-01", name: "Paper 1" })).content[0].text,
    ).toContain("Paper 1, 2027-06-01");
    await new Promise((resolve) => setTimeout(resolve, 2));
    await tool("set_exam_date", { date: "2027-06-08", name: "Paper 2", importance: 2 });
    const text = (await tool("study_progress")).content[0].text;
    expect(text).toContain("Exams: Paper 1 2027-06-01; Paper 2 2027-06-08 (counts 2).");
  });
});

describe("list_topics and record_past_attempt", () => {
  it("lists topic ids and records an old marked answer against one", async () => {
    const db = openDatabase(":memory:");
    const store = new MemoryStore();
    const data = emptyStudentData("dev");
    data.map.items = [
      {
        id: "area",
        label: "Area of a rectangle",
        sourceQuote: "The area of a rectangle is its length times its width.",
        source: { fileName: "L1.pdf", pages: [2] },
      },
    ];
    await store.save(data);
    const deps = { store, tunables: await loadTunables(), tutorLog: new TutorLog(db), db };
    const handler = createMcpHandler(() => createServer(deps));
    const tool = (name: string, args: object = {}) =>
      call(handler, "tools/call", { name, arguments: args });
    expect((await tool("list_topics")).content[0].text).toBe("- area: Area of a rectangle");
    const attempt = {
      itemId: "area",
      question: "Find the area of a 3 by 4 rectangle.",
      answer: "12",
      score: 1,
      markingConfidence: 0.8,
      feedback: "Correct.",
      answeredOn: "2026-11-01",
    };
    expect((await tool("record_past_attempt", attempt)).content[0].text).toBe("Recorded.");
    const unknown = await tool("record_past_attempt", { ...attempt, itemId: "volume" });
    expect(unknown.isError).toBe(true);
    expect((await tool("study_progress")).content[0].text).toContain("1 attempt, learned");
  });
});

it("serves the selected learner after importing an older record into a used store", async () => {
  const { db, deps, learner, tool } = await setup();
  const source = openDatabase(":memory:");
  onTestFinished(() => {
    vi.unstubAllEnvs();
    source.close();
    db.close();
  });
  const older = uuidv7(0);
  source
    .prepare("INSERT INTO learners (id,created_at,updated_at) VALUES (?,?,?)")
    .run(older, utcNow(), utcNow());
  new TutorLog(source).addNote(older, "imported note");
  deps.tutorLog.addNote(learner, "resident note");
  importLearner(db, exportLearner(source, older));
  expect(() => createServer(deps)).toThrow(/VANILLA_LOCAL_LEARNER_ID/);
  vi.stubEnv("VANILLA_LOCAL_LEARNER_ID", learner);
  const resident = (await tool("get_learner_record")).content[0].text;
  expect(resident).toContain("resident note");
  expect(resident).not.toContain("imported note");
  vi.stubEnv("VANILLA_LOCAL_LEARNER_ID", older);
  const imported = (await tool("get_learner_record")).content[0].text;
  expect(imported).toContain("imported note");
  expect(imported).not.toContain("resident note");
  await tool("save_learner_note", { note: "after import" });
  expect(deps.tutorLog.notes(older)).toHaveLength(2);
  expect(deps.tutorLog.notes(learner)).toHaveLength(1);
});
