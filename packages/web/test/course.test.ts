import { expect, it, vi } from "vitest";
import { emptyStudentData, FakeLlm, loadTunables, MemoryStore } from "@synapse/core";
import { createApp } from "../src/app.js";

const origin = "http://localhost";
const first = {
  id: "private-area-id",
  label: "Private label",
  exampleQuestion: "What is the area of a 2 by 3 rectangle?",
  sourceQuote: "Private passage about multiplying the side lengths.",
  source: { fileName: "private-notes.txt", pages: [2, 3] },
};

async function setup() {
  const store = new MemoryStore();
  const llm = new FakeLlm([]);
  const app = createApp({ store, llm, tunables: await loadTunables() });
  async function post(route: "example" | "compare", body: unknown) {
    const response = await app.request("/api/course/" + route, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    expect(response.headers.get("cache-control")).toContain("no-store");
    return response;
  }
  return { app, store, llm, post };
}

it("returns only an example and its token before a nonblank attempt and leaves the queue intact", async () => {
  const { store, llm, post } = await setup();
  const data = emptyStudentData("dev");
  data.map.items = [first];
  data.queue = [
    {
      id: "private-queue-id",
      version: 1,
      format: "free-text",
      answerType: "text",
      prompt: "Private queued prompt",
      itemIds: [first.id],
      rubric: [{ itemId: first.id, marks: 1, criteria: "Private rubric" }],
      difficulty: null,
      createdAt: "2026-12-16T00:00:00.000Z",
    },
  ];
  await store.save(data);
  const save = vi.spyOn(store, "save");

  const response = await post("example", {});
  expect(response.status).toBe(200);
  const example = (await response.json()) as { token: string };
  expect(example).toEqual({ prompt: first.exampleQuestion, token: expect.any(String) });
  expect(example.token.trim()).not.toBe("");
  expect(example.token).not.toMatch(/private/i);
  const { token } = example;
  for (const answer of [undefined, null, 0, " \n\t "]) {
    const rejected = await post("compare", { token, answer });
    expect(rejected.status).toBe(400);
    expect(await rejected.text()).not.toMatch(/private/i);
  }
  const compared = await post("compare", { token, answer: "Six square units" });
  expect(compared.status).toBe(200);
  expect(await compared.json()).toEqual({ quote: first.sourceQuote, ...first.source });
  expect(await (await post("example", { after: token })).json()).toEqual({ done: true });
  expect(llm.requests).toEqual([]);
  expect(save).not.toHaveBeenCalled();
  expect(await store.load("dev")).toEqual(data);
});

it("has no examples for an empty course or incomplete evidence", async () => {
  const { store, post } = await setup();
  expect(await (await post("example", {})).json()).toEqual({ done: true });
  const data = emptyStudentData("dev");
  data.map.items = [
    { ...first, sourceQuote: " " },
    { ...first, id: "no-reference", source: undefined },
    { ...first, id: "no-question", exampleQuestion: undefined },
  ];
  await store.save(data);
  expect(await (await post("example", {})).json()).toEqual({ done: true });
});

it("refuses a stale comparison or continuation when an item keeps its ID and prompt but changes source", async () => {
  const { store, post } = await setup();
  const data = emptyStudentData("dev");
  data.map.items = [first];
  await store.save(data);
  const { token } = (await (await post("example", {})).json()) as { token: string };
  data.map.items = [{ ...first, sourceQuote: "Private replacement passage" }];
  await store.save(data);
  for (const rejected of [
    await post("compare", { token, answer: "Private answer" }),
    await post("example", { after: token }),
  ]) {
    expect(rejected.status).toBe(409);
    expect(await rejected.text()).not.toMatch(/private/i);
  }
});

it("keeps mismatched learners and read failures private and allows a clean retry", async () => {
  const { store, post } = await setup();
  const data = emptyStudentData("dev");
  data.map.items = [first];
  await store.save(data);
  const { token } = (await (await post("example", {})).json()) as { token: string };
  const other = emptyStudentData("another-learner");
  other.map.items = [first];
  vi.spyOn(store, "load")
    .mockResolvedValueOnce(other)
    .mockRejectedValueOnce(new Error("private filename and passage"));
  const wrongOwner = await post("example", {});
  expect(wrongOwner.status).toBe(409);
  expect(await wrongOwner.text()).not.toContain(first.exampleQuestion);
  const answer = { token, answer: "Private response" };
  const failed = await post("compare", answer);
  expect(failed.status).toBe(500);
  expect(await failed.text()).not.toMatch(/private/i);
  const retry = await post("compare", answer);
  expect(await retry.json()).toEqual({ quote: first.sourceQuote, ...first.source });
});

it.each(["example", "compare"] as const)(
  "checks the local origin and JSON body on %s",
  async (route) => {
    const { app, store, post } = await setup();
    const load = vi.spyOn(store, "load");
    const path = "/api/course/" + route;
    for (const [url, from] of [
      [origin, ""],
      [origin, "http://localhost:3000"],
      ["https://example.org", "https://example.org"],
    ]) {
      const response = await app.request(url + path, {
        method: "POST",
        headers: { ...(from && { Origin: from }), "Content-Type": "application/json" },
        body: "{}",
      });
      expect(response.status).toBe(403);
      expect(response.headers.get("cache-control")).toContain("no-store");
    }
    const plain = await app.request(path, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "text/plain" },
      body: "{}",
    });
    expect(plain.status).toBe(400);
    expect(load).not.toHaveBeenCalled();
    const malformed = await app.request(path, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: "{",
    });
    expect(malformed.status).toBe(400);
    expect(malformed.headers.get("cache-control")).toContain("no-store");
    expect((await post(route, null)).status).toBe(400);
    expect((await post(route, route === "example" ? { after: [] } : { answer: "a" })).status).toBe(
      400,
    );
  },
);

it("filters marking fields and passages echoed with different case and spacing", async () => {
  const { store, post } = await setup();
  const data = emptyStudentData("dev");
  data.map.items = [
    { ...first, exampleQuestion: 'Decide {"rubric": []}.' },
    { ...first, id: "key", sourceQuote: '{"correctOption": 0}' },
    {
      ...first,
      id: "echo",
      exampleQuestion: "Tell me about " + first.sourceQuote.toUpperCase().replaceAll(" ", "\n "),
    },
  ];
  await store.save(data);
  expect(await (await post("example", {})).json()).toEqual({ done: true });
});

it("typesets only explicit expressions and leaves surrounding markup as literal text", async () => {
  const { store, post } = await setup();
  const data = emptyStudentData("dev");
  data.map.items = [
    {
      ...first,
      exampleQuestion: String.raw`Find <b>x</b> in \(x = \frac{1}{2}\). Price $5.`,
      sourceQuote: String.raw`Notes \[\href{https://example.org}{link}\] <script>bad</script>`,
    },
  ];
  await store.save(data);
  const example = (await (await post("example", {})).json()) as { token: string };
  expect(example).toMatchObject({
    parts: ["Find <b>x</b> in ", { maths: expect.stringContaining("<mfrac>") }, ". Price $5."],
  });
  const result = await (await post("compare", { token: example.token, answer: "1/2" })).json();
  expect(result).toMatchObject({
    parts: ["Notes ", { maths: expect.stringContaining("<code>") }, " <script>bad</script>"],
  });
  expect(JSON.stringify(result)).not.toContain("<a ");
});

it("opens saved work at the app root and handles an unreadable record without an upload prompt", async () => {
  const { app, store } = await setup();
  const data = emptyStudentData("dev");
  data.map.items = [first];
  await store.save(data);
  const page = await app.request("/");
  expect(page.headers.get("cache-control")).toContain("no-store");
  const html = await page.text();
  expect(html).toMatch(/data-course="?saved/);
  expect(html).toContain("/course.mjs");
  expect(html).not.toContain(first.exampleQuestion);
  expect(html).not.toContain(first.sourceQuote);
  expect((await app.request("/course.mjs")).headers.get("content-type")).toMatch(/javascript/);
  expect((await app.request("/course.mp3")).headers.get("content-type")).toBe("audio/mpeg");
  vi.spyOn(store, "load").mockRejectedValue(new Error("private filename"));
  for (const path of ["/", "/status"]) {
    const result = await app.request(path);
    expect(result.status).toBe(500);
    expect(await result.text()).not.toMatch(/private filename|Sort files/);
  }
});
