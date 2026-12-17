// Validate the output passed to extraction's save callback (ADR-0050, ADR-0088).
import { z } from "zod";
import { Classification } from "../extraction/classify.js";
import { itemSharesFrom } from "../extraction/past-papers.js";
import { SyllabusContent } from "../extraction/syllabus.js";
import { CourseMap, Item, ItemId } from "../map/types.js";

const fileName = z.string().min(1);
const sourceFile = Classification.pick({ kind: true, number: true, year: true }).extend({
  fileName,
  /** Past papers only (ADR-0044). Absent or null: not chosen yet. */
  reservation: z.enum(["timed", "practice"]).nullable().optional(),
});
const syllabus = SyllabusContent.extend({
  source: z.enum(["uploaded", "inferred", "found-online"]),
  fileName: fileName.nullable(),
});
const merge = z.object({
  mergedId: ItemId,
  survivorId: ItemId,
  pass: z.enum(["exact-label", "llm-judge"]),
  reason: z.string(),
  merged: Item,
});

// z.record drops the key "__proto__". Validate own entries from JSON or
// the calculator's dictionary, then create data properties for every ID.
export const PaperShares = z
  .preprocess(
    (value) => {
      if (value === null || typeof value !== "object") return undefined;
      const prototype = Object.getPrototypeOf(value);
      if (prototype !== Object.prototype && prototype !== null) return undefined;
      return Object.entries(value);
    },
    z.array(z.tuple([ItemId, z.number().nonnegative()])),
  )
  .transform((entries) => Object.fromEntries(entries));

const paper = z.object({
  fileName,
  year: z.number().int().nullable(),
  sections: z.array(
    z.object({
      name: z.string(),
      choose: z.number().int().positive().nullable(),
      questionNumbers: z.array(z.string()).nonempty(),
    }),
  ),
  parts: z
    .array(
      z.object({
        id: z.string().min(1),
        question: z.string().min(1),
        label: z.string(),
        text: z.string().min(1),
        share: z.number().min(0).max(1),
        marks: z.number().nonnegative().nullable().optional(),
        fullText: z.string().min(1).nullable().optional(),
      }),
    )
    .nonempty(),
  tags: z.array(
    z.object({
      partId: z.string(),
      primary: z.array(ItemId),
      secondary: z.array(ItemId),
      guessed: z.boolean().optional(),
    }),
  ),
  // Incomplete tags never block the upload (#539): a part with no primary item
  // is saved as a gap, and dropped tags are reported, not stored.
  unmapped: z.array(z.string()),
  rejectedTags: z.array(z.object({ partId: z.string(), itemId: z.string() })),
  itemShares: PaperShares,
});

const extraction = z.object({
  files: z.array(sourceFile),
  syllabus,
  map: CourseMap,
  merges: z.array(merge),
  linkLog: z.array(z.string()),
  papers: z.array(paper),
});
export type MapData = z.infer<typeof extraction>;

/** Foreign keys and uniqueness constraints handle the relationships between
 * rows. Check the remaining relationships across fields and derived values. */
export function checkedMapData(input: unknown): MapData {
  const data = extraction.parse(input);
  const { files, syllabus, map, merges, papers } = data;
  if (!map.items.length) throw new Error("Cannot publish an empty course");
  const sources = new Map(files.map((f) => [f.fileName, f]));
  if (
    syllabus.source === "uploaded" &&
    (!syllabus.fileName || sources.get(syllabus.fileName)?.kind !== "syllabus")
  ) {
    throw new Error("Expected the uploaded syllabus file");
  }
  const ids = new Set(map.items.map((i) => i.id));
  for (const row of merges) {
    if (row.mergedId !== row.merged.id || ids.has(row.mergedId)) {
      throw new Error("Expected the original merged item and a distinct survivor");
    }
  }
  if (files.some((f) => f.kind !== "past-paper" && f.reservation))
    throw new Error("Only a past paper can be saved for timed conditions");
  if (files.filter((f) => f.kind === "past-paper").length !== papers.length)
    throw new Error("Expected the selected past papers");
  for (const p of papers) {
    const source = sources.get(p.fileName);
    if (source?.kind !== "past-paper" || source.year !== p.year)
      throw new Error("Unexpected paper file or year");
    if (
      p.parts.length !== p.tags.length ||
      p.parts.some((part, i) => p.tags[i]!.partId !== part.id)
    ) {
      throw new Error("Expected one tag list per part in extraction order");
    }
    if (p.tags.some((t) => t.guessed && t.primary.length !== 1))
      throw new Error("A guessed tag names exactly one primary item");
    const gaps = p.tags.filter((t) => t.primary.length === 0).map((t) => t.partId);
    if (gaps.length !== p.unmapped.length || gaps.some((id, i) => p.unmapped[i] !== id))
      throw new Error("Expected the parts without a primary item as unmapped");
    // A calculator and its saved output can both omit the same key (#293).
    // Derive the required IDs independently from the primary tags.
    const primary = new Set(p.tags.flatMap((t) => t.primary));
    const shares = itemSharesFrom(p.parts, p.tags);
    if (
      Object.keys(p.itemShares).length !== primary.size ||
      [...primary].some(
        (id) =>
          !Object.hasOwn(p.itemShares, id) ||
          !Object.hasOwn(shares, id) ||
          !Number.isFinite(shares[id]) ||
          shares[id] !== p.itemShares[id],
      )
    ) {
      throw new Error("Paper shares do not match primary tags");
    }
  }
  return data;
}
