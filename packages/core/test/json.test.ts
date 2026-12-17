import { describe, expect, it } from "vitest";
import { z } from "zod";
import { completeJson, extractJson, FakeLlm, LlmOutputError } from "../src/index.js";

const schema = z.object({ sourceQuote: z.string() });
const quote = {
  sourceQuote: 'A double quote ("):\n```ts\nconst flag = true;\n```\nA trailing backslash \\',
};
const json = JSON.stringify(quote);

describe("JSON replies containing Markdown", () => {
  it.each([
    ["plain", json],
    ["fenced", "```json\n" + json + "\n```"],
    ["unlabelled with prose", "Here it is:\r\n```\r\n" + json + "\r\n```\r\nEnd."],
    ["inline", "Result: ```json " + json + "```."],
    ["bracketed label", "[Result]\n```json\n" + json + "\n```"],
    ["quoted label", '"Answer":\n```json\n' + json + "\n```"],
    ["label and inch mark", '[Result] Width 5": ```json ' + json + "```"],
  ])("keeps the full quote on the first attempt (%s)", async (_, reply) => {
    const llm = new FakeLlm([reply]);
    expect(await completeJson(llm, { messages: [] }, schema)).toEqual(quote);
    expect(llm.requests).toHaveLength(1);
  });

  it("keeps a JSON example inside a string even when the example parses by itself", () => {
    const example = "Use ```true``` here";
    for (const value of [example, [example], { sourceQuote: example }]) {
      expect(extractJson(JSON.stringify(value))).toEqual(value);
    }
  });

  it.each([
    ["next line", "\n", ""],
    ["inline", " ", ""],
    ["before another block", "\n", '\nNot this (6" is wrong):\n```json\n{"a":"wrong"}\n```'],
    ["inline before another block", " ", ' Or 6": ```json {"a":"wrong"}```'],
  ])("ignores an unmatched inch mark in the preamble (%s)", async (_, gap, after) => {
    const reply = 'The pipe is 5" wide.' + gap + '```json\n{"a":"real"}\n```' + after;
    const llm = new FakeLlm([reply]);
    const answer = await completeJson(llm, { messages: [] }, z.object({ a: z.string() }));
    expect(answer).toEqual({ a: "real" });
    expect(llm.requests).toHaveLength(1);
  });

  it("rejects raw line breaks inside a JSON string containing a fenced example", async () => {
    const invalid = '{"sourceQuote":"Example:\n```json\n{"sourceQuote":"wrong"}\n```\n"}';
    const llm = new FakeLlm([invalid, json]);
    expect(await completeJson(llm, { messages: [] }, schema)).toEqual(quote);
    expect(llm.requests[1]!.messages.at(-1)!.content).toMatch(/not valid JSON/);
  });

  it("requests a correction when a heading looks like an unfinished array", async () => {
    const ambiguous = '[5" diameter]\n```json\n{"sourceQuote":"example"}\n```';
    const llm = new FakeLlm([ambiguous, json]);
    expect(await completeJson(llm, { messages: [] }, schema)).toEqual(quote);
    expect(llm.requests).toHaveLength(2);
  });

  it("rejects a truncated object even when it contains a valid example", () => {
    expect(() => extractJson('{"sourceQuote":"Use ```true``` here"')).toThrow(SyntaxError);
  });

  it("asks for another reply when the first block is broken", async () => {
    const broken =
      '```json\n{"sourceQuote":}\n```\nExample:\n```json\n{"sourceQuote":"wrong"}\n```';
    const llm = new FakeLlm([broken, json]);
    expect(await completeJson(llm, { messages: [] }, schema)).toEqual(quote);
    expect(llm.requests[1]!.messages.at(-1)!.content).toMatch(/not valid JSON/);
  });

  it("retries a broken block even when the prose quotes would hide it", async () => {
    const broken = '5" wide: ```json {"sourceQuote":}``` or 6": ```json {"sourceQuote":"wrong"}```';
    const llm = new FakeLlm([broken, json]);
    expect(await completeJson(llm, { messages: [] }, schema)).toEqual(quote);
    expect(llm.requests).toHaveLength(2);
  });

  it("still rejects a missing closing fence and a correction with the wrong shape", async () => {
    const llm = new FakeLlm(["```json\n" + json, '```json\n{"sourceQuote":false}\n```']);
    await expect(completeJson(llm, { messages: [] }, schema)).rejects.toThrow(LlmOutputError);
    expect(llm.requests).toHaveLength(2);
  });
});

it("rejects incomplete fences and duplicate keys even with embedded examples", () => {
  expect(() => extractJson('```json {"a":1}x')).toThrow();
  expect(() => extractJson('```json {"a":"```","a":1}```')).toThrow();
  const root = 'a quote " before ```json {} ```';
  expect(extractJson(JSON.stringify(root))).toBe(root);
});
