import { describe, expect, it } from "vitest";
import {
  classifyDocument,
  FakeLlm,
  loadTunables,
  readPastPaper,
  type LlmImage,
  type UploadedDocument,
} from "../src/index.js";

// Synthetic pages and placeholder image bytes only.
const image = (n: number): LlmImage => ({ mediaType: "image/png", data: `cGFnZS${n}` });
const scan: UploadedDocument = {
  name: "2019 paper.pdf",
  pages: ["", "", "3"],
  pageImages: [image(1), image(2), image(3)],
};

const classification = JSON.stringify({
  kind: "past-paper",
  title: "Electronics 2019",
  description: "past exam paper",
  year: 2019,
  number: null,
  numberEnd: null,
  confidence: 0.9,
  reason: "The first page is the paper's cover.",
});

describe("scanned pages (#44)", () => {
  it("classifies a scan from its page images when the model reads images", async () => {
    const tunables = await loadTunables();
    const llm = new FakeLlm([classification], { supportsImages: true });
    const result = await classifyDocument(llm, scan, tunables);
    expect(result).toMatchObject({ kind: "past-paper", year: 2019, pagesWithText: 1 });
    const message = llm.requests[0]!.messages[0]!;
    // Only pages with no text go as images, in page order; page 3 has text.
    expect(message.images).toEqual([image(1), image(2)]);
    expect(message.content).toContain("--- page 1 (no text; image attached) ---");
    expect(message.content).toContain("--- page 3 ---\n3");
  });

  it("sends no images to a text-only model, or when the app rendered none", async () => {
    const tunables = await loadTunables();
    const textOnly = new FakeLlm([classification]);
    await classifyDocument(textOnly, scan, tunables);
    expect(textOnly.requests[0]!.messages[0]!.images).toBeUndefined();
    expect(textOnly.requests[0]!.messages[0]!.content).toContain("--- page 1 ---\n");

    const unrendered = new FakeLlm([classification], { supportsImages: true });
    await classifyDocument(unrendered, { name: scan.name, pages: scan.pages }, tunables);
    expect(unrendered.requests[0]!.messages[0]!.images).toBeUndefined();
  });

  it("reads a scanned past paper's structure from its images, without guessing wording", async () => {
    const llm = new FakeLlm(
      [
        JSON.stringify({
          sections: [],
          questions: [
            {
              number: "1",
              share: 1,
              parts: [
                { label: "a", marks: 5, text: "Find the current", starts: "Find", ends: "current" },
              ],
            },
          ],
        }),
        JSON.stringify({ parts: [{ partId: "Q1(a)", primary: ["ohm"], secondary: [] }] }),
      ],
      { supportsImages: true },
    );
    const result = await readPastPaper(llm, scan, 2019, [{ id: "ohm", label: "Ohm's law" }]);
    expect(llm.requests[0]!.messages[0]!.images).toEqual([image(1), image(2)]);
    expect(result.parts.map((p) => p.id)).toEqual(["Q1(a)"]);
    expect(result.itemShares).toEqual({ ohm: 1 });
    // The wording isn't in any page text, so it is not kept.
    expect(result.parts[0]!.fullText).toBeNull();
  });
});
