// Scoring for the model quality bar (ADR-0158, #831). Pure functions: no model
// calls. The rules are described in the fixtures' README; each is team
// judgement, unverified.

import { normaliseQuoteText } from "../extraction/lecture-items.js";
import type { CourseMap } from "../map/types.js";
import type { MarkingResult } from "../marking/result.js";
import type { RubricPart } from "../queue/types.js";

/** Where a text sits on a page, in the normalised form the grounding check uses. */
export interface Span {
  page: number;
  start: number;
  end: number;
}

/** The first place `text` appears in `pages`, or null. Pages count from 1. */
export function findSpan(pages: readonly string[], text: string): Span | null {
  const needle = normaliseQuoteText(text);
  if (!needle) return null;
  for (let i = 0; i < pages.length; i++) {
    const start = normaliseQuoteText(pages[i]!).indexOf(needle);
    if (start >= 0) return { page: i + 1, start, end: start + needle.length };
  }
  return null;
}

function overlaps(a: Span, b: Span): boolean {
  return a.page === b.page && a.start < b.end && b.start < a.end;
}

export interface ExtractionReference {
  items: { id: string; anchors: string[] }[];
  edges: { from: string; to: string }[];
  nonEdges: { a: string; b: string }[];
}

export interface ExtractionCheck {
  kind: "item" | "edge" | "non-edge";
  /** The reference item, or `from → to` / `a — b` for a pair. */
  id: string;
  passed: boolean;
}

/**
 * Which extracted items match each reference item: those whose source quote,
 * found in the item's own source file, overlaps one of the reference anchors.
 */
export function matchReferenceItems(
  map: Pick<CourseMap, "items">,
  documents: readonly { name: string; pages: readonly string[] }[],
  reference: Pick<ExtractionReference, "items">,
): Map<string, Set<string>> {
  const anchorSpans = reference.items.map((ref) => ({
    id: ref.id,
    spans: documents.flatMap((doc) =>
      ref.anchors.flatMap((anchor) => {
        const span = findSpan(doc.pages, anchor);
        return span ? [{ file: doc.name, span }] : [];
      }),
    ),
  }));
  const matches = new Map(reference.items.map((ref) => [ref.id, new Set<string>()]));
  for (const item of map.items) {
    if (!item.sourceQuote) continue;
    const docs = item.source
      ? documents.filter((doc) => doc.name === item.source!.fileName)
      : documents;
    for (const doc of docs) {
      const span = findSpan(doc.pages, item.sourceQuote);
      if (!span) continue;
      for (const ref of anchorSpans) {
        if (ref.spans.some((a) => a.file === doc.name && overlaps(a.span, span))) {
          matches.get(ref.id)!.add(item.id);
        }
      }
    }
  }
  return matches;
}

/** True when the links lead from `from` to `to` in one or more steps. */
function reaches(edges: CourseMap["edges"], from: string, to: string): boolean {
  const seen = new Set([from]);
  const queue = [from];
  while (queue.length) {
    const current = queue.shift()!;
    for (const edge of edges) {
      if (edge.from !== current || seen.has(edge.to)) continue;
      if (edge.to === to) return true;
      seen.add(edge.to);
      queue.push(edge.to);
    }
  }
  return false;
}

/** Every reference check for one extracted map. */
export function scoreExtraction(
  map: Pick<CourseMap, "items" | "edges">,
  documents: readonly { name: string; pages: readonly string[] }[],
  reference: ExtractionReference,
): ExtractionCheck[] {
  const matches = matchReferenceItems(map, documents, reference);
  const of = (id: string) => [...(matches.get(id) ?? [])];
  const checks: ExtractionCheck[] = reference.items.map((ref) => ({
    kind: "item",
    id: ref.id,
    passed: of(ref.id).length > 0,
  }));
  for (const { from, to } of reference.edges) {
    const passed = of(from).some((a) => of(to).some((b) => a !== b && reaches(map.edges, a, b)));
    checks.push({ kind: "edge", id: `${from} → ${to}`, passed });
  }
  for (const { a, b } of reference.nonEdges) {
    const left = of(a);
    const right = of(b);
    const joined =
      left.some((x) => right.includes(x)) ||
      map.edges.some(
        (e) =>
          (left.includes(e.from) && right.includes(e.to)) ||
          (right.includes(e.from) && left.includes(e.to)),
      );
    checks.push({
      kind: "non-edge",
      id: `${a} — ${b}`,
      passed: left.length > 0 && right.length > 0 && !joined,
    });
  }
  return checks;
}

/** Every check of a case fails when the pipeline did not finish. */
export function failedExtractionChecks(reference: ExtractionReference): ExtractionCheck[] {
  return [
    ...reference.items.map((ref) => ({ kind: "item" as const, id: ref.id, passed: false })),
    ...reference.edges.map((e) => ({
      kind: "edge" as const,
      id: `${e.from} → ${e.to}`,
      passed: false,
    })),
    ...reference.nonEdges.map((e) => ({
      kind: "non-edge" as const,
      id: `${e.a} — ${e.b}`,
      passed: false,
    })),
  ];
}

/** Marks a part earned, rounded to whole marks as an exam awards them. */
export function awardedMarks(score: number, marks: number): number {
  return Math.round(score * marks);
}

/** True when every rubric part got full marks. */
export function allFull(result: MarkingResult, rubric: readonly RubricPart[]): boolean {
  return rubric.every((part) => {
    const mark = result.parts.find((p) => p.itemId === part.itemId);
    return mark !== undefined && awardedMarks(mark.score, part.marks) === Math.round(part.marks);
  });
}

/** True when every rubric part got zero. */
export function allZero(result: MarkingResult, rubric: readonly RubricPart[]): boolean {
  return rubric.every((part) => {
    const mark = result.parts.find((p) => p.itemId === part.itemId);
    return mark !== undefined && awardedMarks(mark.score, part.marks) === 0;
  });
}

export interface ReferencePartMark {
  itemId: string;
  marks: number;
  retrieval?: string | undefined;
  carriedFrom?: string | undefined;
}

export interface PartAgreement {
  itemId: string;
  reference: number;
  /** Null when the marking call failed. */
  model: number | null;
  agrees: boolean;
  /** Present when the reference names a verdict. */
  retrievalAgrees?: boolean;
  /** Present when the reference names a step this one follows, or the model does. */
  carriedFromAgrees?: boolean;
}

/** Part-by-part agreement with the reference marks. A failed call disagrees on every part. */
export function markingAgreement(
  result: MarkingResult | null,
  rubric: readonly RubricPart[],
  reference: readonly ReferencePartMark[],
): PartAgreement[] {
  return reference.map((ref) => {
    const part = rubric.find((p) => p.itemId === ref.itemId);
    const mark = result?.parts.find((p) => p.itemId === ref.itemId);
    if (!part || !mark) {
      return { itemId: ref.itemId, reference: ref.marks, model: null, agrees: false };
    }
    const model = awardedMarks(mark.score, part.marks);
    const agreement: PartAgreement = {
      itemId: ref.itemId,
      reference: ref.marks,
      model,
      agrees: model === ref.marks,
    };
    if (ref.retrieval !== undefined) agreement.retrievalAgrees = mark.retrieval === ref.retrieval;
    if (ref.carriedFrom !== undefined || mark.carriedFrom !== undefined) {
      agreement.carriedFromAgrees = mark.carriedFrom === ref.carriedFrom;
    }
    return agreement;
  });
}

/** Share passed, between 0 and 1. No units means nothing passed. */
export function passRate(passed: number, total: number): number {
  return total > 0 ? passed / total : 0;
}
