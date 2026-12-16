// Initial upload, ADR-0050 and ADR-0085. Core owns the sequence, including
// validation before publication. The host supplies file and review interfaces.
import { z } from "zod";
import { activityText, courseText, normalized } from "../activity-text.js";
import type { LlmClient } from "../llm/llm.js";
import { CourseMap } from "../map/types.js";
import { loadTunables, type Tunables } from "../tunables/tunables.js";
import { checkpointKey, tunablesFingerprint, type CheckpointStore } from "./checkpoints.js";
import { classifyDocument, DocumentKind, findGaps, type Gap } from "./classify.js";
import type { UploadedDocument } from "./document.js";
import { inferSyllabus } from "./emergent-syllabus.js";
import { extractLectureItems, quoteAppears, type LectureItems } from "./lecture-items.js";
import { checkLinks, proposeLinks } from "./links.js";
import { mergeLectureItems, type Embedder, type MergeRecord, type MergeResult } from "./merge.js";
import { readPastPaper, type PaperResult } from "./past-papers.js";
import { STEP_CONTRACTS, type CheckpointedStep } from "./step-contracts.js";
import { readSyllabus, type Syllabus } from "./syllabus.js";

const FileChoice = z.strictObject({
  fileName: z.string(),
  kind: DocumentKind,
  number: z.number().int().nullable(),
  year: z.number().int().nullable(),
});
export type FileChoice = z.infer<typeof FileChoice>;

export interface ExtractedCourse {
  map: CourseMap;
  files: FileChoice[];
  syllabus: Syllabus;
  /** A5 gaps for re-extraction, including the source of each empty section. */
  uncoveredSections: { fileName: string; title: string; firstPage: number; lastPage: number }[];
  /** Automatic uploads only. Absence means this check did not run. */
  unverifiedPages?: { fileName: string; pages: number[] }[];
  merges: MergeRecord[];
  linkLog: string[];
  papers: PaperResult[];
}

export type ExtractionStep =
  "classify" | "syllabus" | "items" | "merge" | "links" | "validate" | "infer" | "papers";

export interface ExtractionOptions {
  tunables?: Tunables;
  /** Use the local embedder (ADR-0073). Null uses the label shortlist alone. */
  embedder?: Embedder | null;
  /** Ask before using only labels if the local model fails. Otherwise propagate the failure. */
  confirmLabelMerge?: () => Promise<boolean>;
  progress?: (step: ExtractionStep) => void | Promise<void>;
  fileProgress?: (
    step: "classify" | "items",
    completed: number,
    total: number,
  ) => void | Promise<void>;
  /** A submitted app upload can proceed without editors for file metadata or inferred topics. */
  automatic?: boolean;
  /** Missing and duplicate numbers are advisory in automatic mode. */
  onGaps?: (gaps: Gap[]) => void;
  /** Plain lecture and syllabus headings only, after selection. */
  overview?: (titles: string[]) => void | Promise<void>;
  /** The web adapter returns edits in upload order. Never accept new file names. */
  confirmFiles?: (choices: FileChoice[], gaps: Gap[]) => Promise<unknown>;
  confirmInferred?: (syllabus: Syllabus) => Promise<boolean>;
  save?: (course: ExtractedCourse) => Promise<void>;
  /**
   * Where finished steps are kept so a rerun with the same files resumes
   * instead of repeating model calls (#137). Confirmations are always asked
   * again; only model output is reused.
   */
  checkpoints?: CheckpointStore;
  /** Run every step again, replacing stored checkpoints. Does not allow replacing a saved course. */
  force?: boolean;
}

/** Only fixed guidance is safe to display. Never forward an underlying model error. */
export class CourseInputError extends Error {}

// A preview is optional. Drop unsuitable headings without rejecting a course.
// Never use a file name, description, item, quote or question as a substitute.
function courseOverview(
  documents: UploadedDocument[],
  send: NonNullable<ExtractionOptions["overview"]>,
) {
  const fileNames = new Set(documents.map((doc) => normalized(doc.name.replace(/\.[^.]*$/, ""))));
  const marking =
    /\b(?:answers?(?: *keys?)?|solutions?|rubrics?|criteria|distractors?|correct *option|mark(?:ing)? *schemes?)\b/i;
  const personal =
    /\b(?:student(?: *id)?|name|e[- ]?mail|phone|professor|lecturer|contact|author)\b/i;
  let previous: string[] = [];
  return async (titles: string[]) => {
    const seen = new Set<string>();
    const labels: string[] = [];
    for (const title of titles) {
      if (
        typeof title !== "string" ||
        !/\p{L}/u.test(title) ||
        /[^\p{L}\p{M}\p{N} ()&’',:–—-]/u.test(title) ||
        !activityText.safeParse(title).success
      )
        continue;
      const key = normalized(title);
      if (seen.has(key) || fileNames.has(key) || marking.test(key) || personal.test(key)) continue;
      seen.add(key);
      labels.push(title.trim());
    }
    if (labels.length === previous.length && labels.every((s, i) => previous[i] === s)) return;
    previous = labels;
    await send(labels);
  };
}

// A5 sees only sections named by the model. Compare against the original
// physical pages as well. A section span or a list of page numbers alone
// cannot establish that a specific page contributed any usable evidence.
function pagesWithoutEvidence(doc: UploadedDocument, { items }: LectureItems) {
  const remaining = new Set<number>();
  doc.pages.forEach((text, i) => {
    if (text.trim()) remaining.add(i + 1);
  });
  for (const { label, source, sourceQuote, visualQuote } of items) {
    if (
      !sourceQuote ||
      source?.fileName !== doc.name ||
      !courseText.safeParse(label).success ||
      !courseText.safeParse(sourceQuote).success
    )
      continue;
    const visual =
      visualQuote && courseText.safeParse(visualQuote).success ? visualQuote : undefined;
    for (const page of source.pages) {
      if (!remaining.has(page)) continue;
      if (
        quoteAppears(sourceQuote, [page], doc) ||
        (visual && doc.pages[page - 1]!.includes(visual))
      )
        remaining.delete(page);
    }
  }
  return [...remaining];
}

async function mergeWithReview(
  { embedder, confirmLabelMerge }: ExtractionOptions,
  merge: (embedder: Embedder | null) => Promise<MergeResult>,
) {
  if (!embedder || !confirmLabelMerge) return merge(embedder ?? null);
  // Only an embedding failure can take this path. Embedding runs before
  // any paid judgements. Never retry a judge or checkpoint failure here.
  const unavailable = new Error("Local comparison model unavailable");
  const local: Embedder = {
    async embed(texts) {
      try {
        return await embedder.embed(texts);
      } catch {
        throw unavailable;
      }
    },
  };
  try {
    return await merge(local);
  } catch (error) {
    if (error !== unavailable) throw error;
  }
  if ((await confirmLabelMerge()) !== true) throw new CourseInputError("Upload cancelled.");
  return merge(null);
}

export async function extractMap(
  llm: LlmClient,
  documents: UploadedDocument[],
  existing: CourseMap,
  options: ExtractionOptions = {},
): Promise<CourseMap> {
  if (existing.items.length || existing.edges.length || existing.learnTogether.length) {
    throw new CourseInputError("Adding to a saved course is not supported yet.");
  }
  if (
    !documents.length ||
    documents.some((d) => !d.name.trim() || !d.pages.some((p) => p.trim()))
  ) {
    throw new CourseInputError("Choose course files containing readable text.");
  }
  if (new Set(documents.map((d) => d.name)).size !== documents.length) {
    throw new CourseInputError("Choose files with distinct names.");
  }

  const tunables = options.tunables ?? (await loadTunables());
  const settings = tunablesFingerprint(tunables);
  // Reuse a finished step only when everything it read, including what it
  // asks the model, is unchanged. Live and stored results both pass through
  // JSON, so a resumed run sees exactly what an uninterrupted one would.
  const used = new Set<string>();
  const keyFor = (name: CheckpointedStep, inputs: unknown[]) =>
    checkpointKey(name, [...inputs, STEP_CONTRACTS[name]]);
  async function step<T>(
    name: CheckpointedStep,
    inputs: unknown[],
    run: () => Promise<T>,
  ): Promise<T> {
    const store = options.checkpoints;
    if (!store) return run();
    const key = keyFor(name, inputs);
    used.add(key);
    if (!options.force) {
      const stored = await store.get(key);
      if (stored !== undefined) return stored as T;
    }
    const value = JSON.parse(JSON.stringify(await run())) as T;
    await store.put(key, value);
    return value;
  }
  // A check across step outputs failed, so those outputs are the cause.
  // Forget every step this run used, so a retry asks the model again instead
  // of replaying the same rejected replies.
  async function checked<T>(check: () => T): Promise<T> {
    try {
      return check();
    } catch (error) {
      for (const key of used) await options.checkpoints?.delete(key);
      throw error;
    }
  }

  await options.progress?.("classify");
  let sorted = 0;
  const classified = await Promise.all(
    documents.map(async (doc) => {
      const result = await step("classify", [doc, settings], () =>
        classifyDocument(llm, doc, tunables),
      );
      await options.fileProgress?.("classify", ++sorted, documents.length);
      return result;
    }),
  );
  const choices = classified.map(({ fileName, kind, number, year }) => ({
    fileName,
    kind,
    number,
    year,
  }));
  if (options.automatic)
    options.onGaps?.(
      findGaps(classified).filter(
        (gap) => gap.kind === "missing-number" || gap.kind === "duplicate-number",
      ),
    );
  const files = options.confirmFiles
    ? FileChoice.array()
        .length(documents.length)
        .parse(await options.confirmFiles(choices, findGaps(classified)))
    : choices;
  if (files.some((file, i) => file.fileName !== documents[i]!.name)) {
    throw new CourseInputError("Confirm each uploaded file in order.");
  }
  const byName = new Map(documents.map((doc) => [doc.name, doc]));
  const selected = <K extends DocumentKind>(kind: K) =>
    files.filter((file): file is FileChoice & { kind: K } => file.kind === kind);
  function numbered(a: FileChoice, b: FileChoice) {
    if (a.number === null) return b.number === null ? 0 : 1;
    return b.number === null ? -1 : a.number - b.number;
  }
  // Prefer instructional material as the surviving source for duplicates.
  // Never count a scheme as another paper or guess which paper it marks.
  const materials = [
    ...selected("lecture").sort(numbered),
    ...selected("supervision").sort(numbered),
    ...selected("mark-scheme"),
  ];
  if (!materials.length) {
    // The automatic path has no editor to override a misclassification.
    // Replaying the same rejected choices would make Retry ineffective.
    if (options.automatic) for (const key of used) await options.checkpoints?.delete(key);
    throw new CourseInputError("Include lecture notes, a supervision sheet or a mark scheme.");
  }
  const outlines = selected("syllabus");
  if (!options.automatic) {
    if (outlines.length > 1) throw new CourseInputError("Select only one syllabus.");
    if (selected("past-paper").some((paper) => paper.year === null))
      throw new CourseInputError("Supply an exam year for each past paper.");
  }

  await options.progress?.("syllabus");
  const overview =
    (options.automatic || options.confirmFiles) &&
    options.overview &&
    courseOverview(documents, options.overview);
  const titlesByFile = new Map(
    classified.filter((f) => f.kind === "lecture").map((f) => [f.fileName, f.title]),
  );
  const headings = materials.map(({ fileName, kind }) =>
    kind === "lecture" ? [titlesByFile.get(fileName) ?? ""] : [],
  );
  await overview?.(headings.flat());
  // If several outlines compete, infer from the actual content instead of
  // silently attributing the entire course to the first uploaded syllabus.
  const outline = outlines.length === 1 ? outlines[0] : undefined;
  let syllabus: Syllabus | null = null;
  if (outline) {
    const doc = byName.get(outline.fileName)!;
    syllabus = await step("syllabus", [doc], () => readSyllabus(llm, doc));
    headings.push(syllabus.topics.map((topic) => topic.title));
    await overview?.(headings.flat());
  }

  await options.progress?.("items");
  let processed = 0;
  const extracted = await Promise.all(
    materials.map(async ({ fileName, kind }, index) => {
      const doc = byName.get(fileName)!;
      const topics = syllabus?.topics ?? [];
      // Check before storing, so a rejected reply is asked for again.
      const result = await step("items", [doc, topics, kind, !!options.automatic], async () => {
        const lecture = await extractLectureItems(llm, doc, topics, kind, options.automatic);
        const grouped = new Set(lecture.sections.flatMap((s) => s.itemIds));
        if (
          lecture.ungrounded.length ||
          grouped.size !== lecture.items.length ||
          lecture.sections.some((s) => s.firstPage > s.lastPage || s.lastPage > doc.pages.length)
        ) {
          throw new CourseInputError(
            "Source passages or section references could not be verified. Check the files and retry.",
          );
        }
        return lecture;
      });
      await options.fileProgress?.("items", ++processed, materials.length);
      if (overview && kind === "lecture") {
        for (const section of result.sections) {
          if (section.itemIds.length) headings[index]!.push(section.title);
        }
        await overview(headings.flat());
      }
      return result;
    }),
  );
  const uncoveredSections = await checked(() => {
    const ids = new Set<string>();
    const uncovered: ExtractedCourse["uncoveredSections"] = [];
    for (const lecture of extracted) {
      for (const { itemIds, ...section } of lecture.sections) {
        if (!itemIds.length) uncovered.push({ fileName: lecture.fileName, ...section });
      }
      for (const item of lecture.items) {
        if (ids.has(item.id))
          throw new CourseInputError("Item IDs overlap. Rename the files and retry.");
        ids.add(item.id);
      }
    }
    if (!ids.size)
      throw new CourseInputError(
        materials.every((f) => f.kind === "lecture")
          ? "No lecture items were found. Check the files and retry."
          : "No study material was found. Add notes or worked problems.",
      );
    return uncovered;
  });
  // Count filtered, checked items on both fresh and resumed imports. Do
  // this before merging so a legitimate duplicate retains its own page.
  const unverifiedPages = options.automatic
    ? extracted.flatMap((source) => {
        const pages = pagesWithoutEvidence(byName.get(source.fileName)!, source);
        return pages.length ? [{ fileName: source.fileName, pages }] : [];
      })
    : undefined;
  await options.progress?.("merge");
  const merged = await mergeWithReview(options, (embedder) =>
    step("merge", [extracted, settings, embedder !== null], () =>
      mergeLectureItems(llm, embedder, extracted, tunables),
    ),
  );
  // A sparse answer key may have no transferable method. It stays in the
  // coverage log and must never create a fabricated topic.
  const teaching = merged.lectures.filter((source) => source.items.length);
  const items = teaching.flatMap((lecture) => lecture.items);
  await options.progress?.("links");
  const proposed = await step("links", [teaching], () => proposeLinks(llm, teaching));
  await options.progress?.("validate");
  const { edges, learnTogether, log } = checkLinks(teaching, proposed);

  // The fallback needs the checked links, so finish step 1 here (ADR-0050).
  if (!syllabus) {
    await options.progress?.("infer");
    const inputs = [teaching, edges, settings];
    const inferred = await step("inferred-syllabus", inputs, () =>
      inferSyllabus(llm, teaching, edges, tunables),
    );
    syllabus = inferred.syllabus;
    // Interactive clients can reject the outline. A declined,
    // cancelled or unanswered one is inferred again on retry, not replayed.
    const forget = () => options.checkpoints?.delete(keyFor("inferred-syllabus", inputs));
    let accepted: boolean;
    try {
      accepted = options.confirmInferred
        ? (await options.confirmInferred(structuredClone(syllabus))) === true
        : options.automatic === true;
    } catch (error) {
      // Keep the host's reason (e.g. "Upload cancelled.") if forgetting also fails.
      await Promise.resolve(forget()).catch(() => {});
      throw error;
    }
    if (!accepted) {
      await forget();
      throw new CourseInputError("Confirm the inferred syllabus or upload a course outline.");
    }
    for (const item of items) item.topicId = inferred.itemTopics[item.id];
  }

  // Only now are both uploaded and inferred topic names available. The path
  // is descriptive and never changes item identity or IRT topic membership.
  const titles = new Map(syllabus.topics.map((topic) => [topic.id, topic.title.trim()]));
  for (const item of items) {
    const title = item.topicId && titles.get(item.topicId);
    if (title && item.topicPath && title !== item.topicPath[0]) {
      item.topicPath = [title, ...item.topicPath];
    }
  }

  await options.progress?.("papers");
  const papers: PaperResult[] = [];
  for (const { fileName, year } of selected("past-paper")) {
    const doc = byName.get(fileName)!;
    const paper = await step("paper", [doc, year, items], async () => {
      const result = await readPastPaper(llm, doc, year, items);
      // Keep unmapped parts and rejected tags for review (A6). Duplicate part
      // IDs are ambiguous because the tagging step joins on that ID.
      if (new Set(result.parts.map((p) => p.id)).size !== result.parts.length) {
        throw new CourseInputError("Paper part IDs overlap. Check the paper and retry.");
      }
      return result;
    });
    papers.push(paper);
  }
  // Any final validation of the whole course before save (#513) belongs in
  // this check too, so a rejected course is not rebuilt from the same replies.
  const map = await checked(() => CourseMap.parse({ items, edges, learnTogether }));
  await options.save?.({
    map,
    files,
    syllabus,
    uncoveredSections,
    ...(unverifiedPages ? { unverifiedPages } : {}),
    merges: merged.merges,
    linkLog: log,
    papers,
  });
  return map;
}
