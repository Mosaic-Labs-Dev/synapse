import { describe, expect, it } from "vitest";
import { z } from "zod";
import { completeJson, extractJson, FakeLlm, LlmOutputError } from "../src/index.js";

const ambiguous = String.raw`{"parts":[{"itemId":"other","item\u0049d":"units"}]}`;
const fenced = (text: string) => "```json\n" + text + "\n```";

describe("JSON object keys in model replies", () => {
  it.each([
    '{"ok":true,"ok":true}',
    '{"id":1,"nested":{"id":2},"id":3}',
    ambiguous,
    fenced('{"parts":[{"itemId":"units","itemId":"other"}]}'),
    String.raw`{"a\"b" : 1, "a\u0022b": 2}`,
  ])("rejects a repeated key in %s", (reply) => {
    expect(() => extractJson(reply)).toThrow(SyntaxError);
  });

  it("allows the same key in a parent and in separate array entries", () => {
    const value = {
      itemId: "parent",
      parts: [{ itemId: "units" }, { itemId: "working" }],
    };
    expect(extractJson(JSON.stringify(value))).toStrictEqual(value);
  });

  it("preserves key-like text, braces and escaped quotes inside strings", () => {
    const value = { quote: 'Example: {"itemId":"a","itemId":"b"}', itemId: "units" };
    expect(extractJson(fenced(JSON.stringify(value)))).toStrictEqual(value);
  });
});

describe("completeJson with duplicate keys", () => {
  const schema = z.strictObject({ parts: z.array(z.strictObject({ itemId: z.string() })) });

  it("asks for a correction even if the last value would pass the schema", async () => {
    const corrected = { parts: [{ itemId: "working" }] };
    const llm = new FakeLlm([ambiguous, fenced(JSON.stringify(corrected))]);
    expect(await completeJson(llm, { messages: [] }, schema)).toStrictEqual(corrected);
    expect(llm.requests).toHaveLength(2);
    expect(llm.requests[1]?.messages[0]).toEqual({ role: "assistant", content: ambiguous });
  });

  it.each([
    [ambiguous, "{}", "schema"],
    ["{}", ambiguous, "json"],
  ] as const)(
    "reports only the final failed check after %s then %s",
    async (first, last, failure) => {
      const llm = new FakeLlm([first, last]);
      await expect(completeJson(llm, { messages: [] }, schema)).rejects.toMatchObject({
        failure,
        reply: last,
      });
      expect(llm.requests).toHaveLength(2);
    },
  );

  it("keeps the final ambiguous reply on LlmOutputError after one retry", async () => {
    const last = fenced(ambiguous);
    const llm = new FakeLlm([ambiguous, last]);
    const result = completeJson(llm, { messages: [] }, schema);
    await expect(result).rejects.toThrow(LlmOutputError);
    await expect(result).rejects.toMatchObject({ reply: last });
    expect(llm.requests).toHaveLength(2);
  });
});
