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

  it("still rejects a missing closing fence and a correction with the wrong shape", async () => {
    const llm = new FakeLlm(["```json\n" + json, '```json\n{"sourceQuote":false}\n```']);
    await expect(completeJson(llm, { messages: [] }, schema)).rejects.toThrow(LlmOutputError);
    expect(llm.requests).toHaveLength(2);
  });
});
