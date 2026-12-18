import { expect, it } from "vitest";
import { stretchParts } from "../src/index.js";

function record(reservation: "timed" | "practice" | null) {
  return {
    map: { items: [{ id: "area", label: "Area" }] },
    extraction: {
      files: [{ fileName: "2024.pdf", kind: "past-paper", reservation }],
      papers: [
        {
          fileName: "2024.pdf",
          parts: [
            { id: "1", text: "Mapped part", share: 0.5 },
            { id: "2", text: "Off syllabus part", share: 0 },
            { id: "3", text: "  ", share: 0 },
          ],
          tags: [{ partId: "2", primary: [], secondary: ["area", "gone"] }],
          unmapped: ["2", "3"],
          itemShares: {},
        },
      ],
    },
  };
}

it("lists unmapped parts of a practice paper as Tier A, with known prerequisites", () => {
  expect(stretchParts(record("practice"))).toEqual([
    {
      fileName: "2024.pdf",
      partId: "2",
      text: "Off syllabus part",
      tier: "A",
      prerequisites: ["area"],
    },
  ]);
});

it("lists nothing for a paper kept for timed use or not yet chosen", () => {
  expect(stretchParts(record("timed"))).toEqual([]);
  expect(stretchParts(record(null))).toEqual([]);
});

it("lists nothing for a record without extraction evidence", () => {
  expect(stretchParts({ map: { items: [] } })).toEqual([]);
  expect(stretchParts("nonsense")).toEqual([]);
});
