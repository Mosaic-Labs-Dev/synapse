import { describe, expect, it } from "vitest";
import { extractJson } from "../src/index.js";

describe("JSON object keys in model replies", () => {
  it("allows the same key in a parent and in separate array entries", () => {
    const value = {
      itemId: "parent",
      parts: [{ itemId: "units" }, { itemId: "working" }],
    };
    expect(extractJson(JSON.stringify(value))).toStrictEqual(value);
  });

  it("preserves key-like text, braces and escaped quotes inside strings", () => {
    const value = { quote: 'Example: {"itemId":"a","itemId":"b"}', itemId: "units" };
    const reply = "```json\n" + JSON.stringify(value) + "\n```";
    expect(extractJson(reply)).toStrictEqual(value);
  });
});
