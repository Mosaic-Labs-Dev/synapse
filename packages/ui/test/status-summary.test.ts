import { describe, expect, it } from "vitest";
import { statusSummary } from "@synapse/ui";

describe("status summary", () => {
  it("reports empty counts, including an empty queue", () => {
    expect(statusSummary({ items: 0, edges: 0, queuedQuestions: 0, tunables: 0 })).toBe(
      "The map has 0 items and 0 links. The queue holds 0 questions. The server has 0 tunables.",
    );
  });

  it("keeps each count with its label and excludes unrelated fields", () => {
    const status = { items: 3, edges: 1, queuedQuestions: 1, tunables: 2, id: "ignored" };
    expect(statusSummary(status)).toBe(
      "The map has 3 items and 1 link. The queue holds 1 question. The server has 2 tunables.",
    );
  });
});
