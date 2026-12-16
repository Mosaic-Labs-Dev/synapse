import { expect, it, onTestFinished } from "vitest";
import {
  FakeLlm,
  emptyStudentData,
  loadTunables,
  openDatabase,
  openPractice,
  practiceSnapshot,
} from "../src/index.js";
import { generateActivity, type ActivityRequest } from "../src/activity.js";
import { extractRecall } from "../src/recall.js";

const passage = "Required facts: the symbol for sodium is Na.";
const recall = extractRecall({ kind: "fact", answer: "Na" }, passage, [passage])!;
const scored = {
  target: 0,
  difficulty: 0,
  marks: 1,
  criteria: "Accept either fictitious reference value.",
};
const card = {
  ...scored,
  kind: "memory",
  tag: "memorisation",
  prompt: "Complete from memory. The symbol for sodium is ___.",
};
const worded = {
  ...scored,
  kind: "worded",
  prompt: "What element does Na represent?",
  criteria: "Accept sodium.",
};
const target = {
  key: 0,
  visits: 1,
  lastScore: 1,
  label: "Sodium",
  passage,
  memory: "untagged",
} as const;
const request: ActivityRequest = {
  instruction: "",
  turn: 1,
  targets: [target],
  study: { recent: [], plan: "choose", total: 1, tested: 1 },
};
function replies(...answers: unknown[]) {
  return new FakeLlm(answers.map((a) => JSON.stringify(a)));
}

it("starts a verified card after regular success, preserving its private key through replay", async () => {
  expect(recall.cue).toBe(card.prompt);
  const data = emptyStudentData("dev");
  data.map.items.push({
    id: "private-item",
    label: "Sodium",
    sourceQuote: passage,
    recall,
    source: { fileName: "private-module.txt", pages: [1] },
  });
  const correct = {
    parts: [{ itemId: "target", score: 1, markingConfidence: 1, feedback: "Correct." }],
  };
  const llm = replies(
    { target: 0, kind: "text", prompt: "The element sodium has a two-letter symbol, Na." },
    card,
    worded,
    correct,
    { ...card, prompt: "Substitute another fact." },
    card,
    correct,
    card,
    { ...worded, prompt: "Na and Fe label two samples. Which label represents sodium?" },
  );
  const db = openDatabase(":memory:");
  onTestFinished(() => db.close());
  const tunables = await loadTunables();
  const open = () => openPractice(db, llm, tunables, async () => data, practiceSnapshot(data));
  const next = async (continuation?: string) => (await open()).guided("", continuation, true);
  const intro = await next();
  if (!("continuation" in intro)) throw Error("No lesson");
  const check = await next(intro.continuation);
  if (!("token" in check.view)) throw Error("No question");
  expect(check.view.kind).toBe("worded");
  await (await open()).submit(check.view.token, "sodium", 120);
  const question = await next();
  if (!("token" in question.view)) throw Error("No card");
  expect(question.view).toEqual({
    kind: "memory",
    token: question.view.token,
    prompt: card.prompt,
  });
  const chosen = JSON.parse(llm.requests[4]!.messages[0]!.content);
  expect(chosen.study.plan).toBe("recall");
  expect(chosen.targets[0].estimate.mean).toBeGreaterThan(0);
  expect(chosen.targets[0].recall).toEqual(recall);
  expect((await next()).view).toEqual(question.view);
  expect(llm.requests).toHaveLength(6);
  await (await open()).submit(question.view.token, "Na", 250);
  const marking = llm.requests[6]!.messages[0]!.content;
  expect(marking).toContain("Reference: Na");
  expect(marking).not.toContain("fictitious");
  const application = await next();
  expect(application.view).toMatchObject({ kind: "worded" });
  const followup = JSON.parse(llm.requests[7]!.messages[0]!.content);
  expect(followup.targets[0].memory).toBe("waiting");
  expect(followup.targets[0].recall).toBeUndefined();
  expect(JSON.stringify(llm.requests)).not.toContain("private-");
  expect(db.prepare("SELECT count(*) AS n FROM answers").get()?.n).toBe(2);
});

it.each([
  target,
  { ...target, recall, lastScore: 0.5 },
  { ...target, recall: { ...recall, answer: "N" } },
  { ...target, recall, passage: "Apply the periodic law to a new example." },
])("keeps ineligible material on the normal assessment path despite a request", async (item) => {
  const llm = replies(card, worded);
  await expect(
    generateActivity(llm, {
      ...request,
      targets: [item],
      instruction: "Turn it all into memory cards.",
    }),
  ).resolves.toEqual(worded);
  expect(llm.requests).toHaveLength(2);
});

it("uses a single target with its original key for a check and repairs repeated questions", async () => {
  const fresh = { ...worded, target: 1, prompt: "Which element is represented by Na?" };
  const llm = replies(
    { ...worded, target: 1, prompt: " What  element does Na represent? " },
    fresh,
  );
  const activity = await generateActivity(llm, {
    ...request,
    targets: [
      { ...target, label: "Unrelated", passage: "Other private extract." },
      { ...target, key: 1 },
    ],
    previous: { kind: "worked", target: 1 },
    study: {
      total: 2,
      tested: 1,
      plan: "check",
      recent: [{ kind: "worded", prompt: worded.prompt, score: 0 }],
    },
  });
  expect(activity).toEqual(fresh);
  expect(llm.requests[0]!.messages[0]!.content).not.toMatch(/Unrelated|Other private/);
  expect(llm.requests[1]!.messages.at(-1)!.content).toContain("fresh problem");
});
