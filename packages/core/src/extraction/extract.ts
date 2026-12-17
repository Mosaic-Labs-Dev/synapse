// Initial upload, ADR-0050 and ADR-0085. Core owns the sequence, including
// validation before publication. The host supplies file and review interfaces.
import { z } from "zod";
import type { LlmClient } from "../llm/llm.js";
import { CourseMap } from "../map/types.js";
import { loadTunables, type Tunables } from "../tunables/tunables.js";
import { checkpointKey, tunablesFingerprint, type CheckpointStore } from "./checkpoints.js";
import { classifyDocument, DocumentKind, findGaps, type Gap } from "./classify.js";
import type { SourceFilePages } from "../db/source-pages.js";
import type { UploadedDocument } from "./document.js";
import { inferSyllabus } from "./emergent-syllabus.js";
import { extractLectureItems } from "./lecture-items.js";
import { checkLinks, proposeLinks } from "./links.js";
import { mergeLectureItems, type Embedder, type MergeRecord } from "./merge.js";
import { itemSharesFrom, readPastPaper, type PaperResult } from "./past-papers.js";
import { STEP_CONTRACTS, type CheckpointedStep } from "./step-contracts.js";
import { readSyllabus, type Syllabus } from "./syllabus.js";

const FileChoice = z.strictObject({
  fileName: z.string(),
  kind: DocumentKind,
  number: z.number().int().nullable(),
  year: z.number().int().nullable(),
  /**
   * The student's choice for a past paper (ADR-0044): saved for timed conditions,
   * or direct practice allowed. Absent or null means not chosen yet, and the
   * paper is withheld from practice. Never preselected (C30).
   */
  reservation: z.enum(["timed", "practice"]).nullable().optional(),
});
export type FileChoice = z.infer<typeof FileChoice>;

export interface ExtractedCourse {
  map: CourseMap;
  files: FileChoice[];
  syllabus: Syllabus;
  /** A5 gaps for re-extraction, including the source of each empty section. */
  uncoveredSections: { fileName: string; title: string; firstPage: number; lastPage: number }[];
  merges: MergeRecord[];
  linkLog: string[];
  papers: PaperResult[];
  /** Each uploaded file's page text, so the lesson review can cite it later (#707). */
  sourcePages: SourceFilePages[];
}

/** A primary item the model guessed for a past-paper part, for the student to review (#539). */
export interface GuessedTag {
  fileName: string;
  partId: string;
  /** The part's short ask. */
  text: string;
  itemId: string;
}

export type ExtractionStep =
  "classify" | "syllabus" | "items" | "merge" | "links" | "validate" | "papers";

export interface ExtractionOptions {
  tunables?: Tunables;
  /** Use the local embedder (ADR-0073). Tests can use the label shortlist alone. */
  embedder?: Embedder | null;
  progress?: (step: ExtractionStep) => void | Promise<void>;
  /** The web adapter returns edits in upload order. Never accept new file names. */
  confirmFiles?: (choices: FileChoice[], gaps: Gap[]) => Promise<unknown>;
  confirmInferred?: (syllabus: Syllabus) => Promise<boolean>;
  /**
   * Shows guessed paper tags for review (#539). The host returns one answer per
   * guess, in order: an item ID to keep or replace the guess, or null for no
   * item. Without this option, guesses are saved still marked as guesses.
   */
  confirmGuesses?: (
    guesses: GuessedTag[],
    items: { id: string; label: string }[],
  ) => Promise<unknown>;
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
  const classified = await Promise.all(
    documents.map((doc) =>
      step("classify", [doc, settings], () => classifyDocument(llm, doc, tunables)),
    ),
  );
  const choices = classified.map(({ fileName, kind, number, year }) => ({
    fileName,
    kind,
    number,
    year,
  }));
  const files: FileChoice[] = options.confirmFiles
    ? FileChoice.array()
        .length(documents.length)
        .parse(await options.confirmFiles(choices, findGaps(classified)))
    : choices;
  if (files.some((file, i) => file.fileName !== documents[i]!.name)) {
    throw new CourseInputError("Confirm each uploaded file in order.");
  }
  const byName = new Map(documents.map((doc) => [doc.name, doc]));
  const selected = (kind: DocumentKind) => files.filter((file) => file.kind === kind);
  const lectures = selected("lecture").sort((a, b) => {
    if (a.number === null) return b.number === null ? 0 : 1;
    return b.number === null ? -1 : a.number - b.number;
  });
  if (!lectures.length) throw new CourseInputError("Include at least one lecture.");
  if (selected("syllabus").length > 1) throw new CourseInputError("Select only one syllabus.");
  if (files.some((file) => file.kind !== "past-paper" && file.reservation)) {
    throw new CourseInputError("Only a past paper can be saved for timed conditions.");
  }
  if (selected("past-paper").some((paper) => paper.year === null)) {
    throw new CourseInputError("Supply an exam year for each past paper.");
  }
  if (selected("mark-scheme").length || selected("supervision").length) {
    throw new CourseInputError(
      "Mark schemes and supervision sheets are not supported yet. Exclude them to continue.",
    );
  }

  await options.progress?.("syllabus");
  const outline = selected("syllabus")[0];
  let syllabus: Syllabus | null = null;
  if (outline) {
    const doc = byName.get(outline.fileName)!;
    syllabus = await step("syllabus", [doc], () => readSyllabus(llm, doc));
  }

  await options.progress?.("items");
  const extracted = await Promise.all(
    lectures.map((lecture) => {
      const doc = byName.get(lecture.fileName)!;
      const topics = syllabus?.topics ?? [];
      // Check before storing, so a rejected reply is asked for again.
      return step("items", [doc, topics], async () => {
        // Lectures may run out of order. Use the original import position only
        // on failure, without exposing filenames, replies or validation text.
        const problem = (reason: string) =>
          new CourseInputError(
            `File ${documents.indexOf(doc) + 1} of ${documents.length}. ${reason} Retry with the same files.`,
          );
        const lecture = await extractLectureItems(llm, doc, topics, (check) =>
          problem(
            check === "json"
              ? "The model’s reply could not be read."
              : "The model returned incomplete or invalid ideas.",
          ),
        );
        if (lecture.ungrounded.length) throw problem("The source passages could not be verified.");
        const grouped = new Set(lecture.sections.flatMap((s) => s.itemIds));
        if (
          grouped.size !== lecture.items.length ||
          lecture.sections.some((s) => s.firstPage > s.lastPage || s.lastPage > doc.pages.length)
        ) {
          throw problem("The section references could not be verified.");
        }
        return lecture;
      });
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
          throw new CourseInputError("Item IDs overlap. Rename the lecture files and retry.");
        ids.add(item.id);
      }
    }
    if (!ids.size)
      throw new CourseInputError("No lecture items were found. Check the files and retry.");
    return uncovered;
  });
  await options.progress?.("merge");
  const embedder = options.embedder ?? null;
  const merged = await step("merge", [extracted, settings, embedder !== null], () =>
    mergeLectureItems(llm, embedder, extracted, tunables),
  );
  const items = merged.lectures.flatMap((lecture) => lecture.items);
  await options.progress?.("links");
  const proposed = await step("links", [merged.lectures], () => proposeLinks(llm, merged.lectures));
  await options.progress?.("validate");
  const { edges, learnTogether, log } = checkLinks(merged.lectures, proposed);

  // The fallback needs the checked links, so finish step 1 here (ADR-0050).
  if (!syllabus) {
    const inputs = [merged.lectures, edges, settings];
    const inferred = await step("inferred-syllabus", inputs, () =>
      inferSyllabus(llm, merged.lectures, edges, tunables),
    );
    syllabus = inferred.syllabus;
    // Keep an inferred syllabus only once the student accepts it. A declined,
    // cancelled or unanswered one is inferred again on retry, not replayed.
    const forget = () => options.checkpoints?.delete(keyFor("inferred-syllabus", inputs));
    let accepted: boolean;
    try {
      accepted = (await options.confirmInferred?.(structuredClone(syllabus))) === true;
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
    papers.push(structuredClone(paper));
  }
  await reviewGuesses(papers, items, options);
  // Any final validation of the whole course before save (#513) belongs in
  // this check too, so a rejected course is not rebuilt from the same replies.
  const map = await checked(() => CourseMap.parse({ items, edges, learnTogether }));
  await options.save?.({
    map,
    files,
    syllabus,
    uncoveredSections,
    merges: merged.merges,
    linkLog: log,
    papers,
    sourcePages: documents.map((d) => ({ fileName: d.name, pages: d.pages })),
  });
  return map;
}

/** Applies the student's answers to guessed paper tags (#539). */
async function reviewGuesses(
  papers: PaperResult[],
  items: { id: string; label: string }[],
  options: ExtractionOptions,
) {
  const guesses: GuessedTag[] = papers.flatMap((paper) =>
    paper.tags
      .filter((t) => t.guessed)
      .map((t) => ({
        fileName: paper.fileName,
        partId: t.partId,
        text: paper.parts.find((p) => p.id === t.partId)!.text,
        itemId: t.primary[0]!,
      })),
  );
  if (!options.confirmGuesses || guesses.length === 0) return;
  const known = new Set(items.map((i) => i.id));
  const answers = z
    .array(z.string().nullable())
    .length(guesses.length)
    .safeParse(
      await options.confirmGuesses(
        structuredClone(guesses),
        items.map(({ id, label }) => ({ id, label })),
      ),
    );
  if (!answers.success || answers.data.some((id) => id !== null && !known.has(id)))
    throw new CourseInputError("Choose a course item or no item for each guessed part.");
  answers.data.forEach((id, i) => {
    const { fileName, partId } = guesses[i]!;
    const tag = papers.find((p) => p.fileName === fileName)!.tags.find((t) => t.partId === partId)!;
    delete tag.guessed;
    tag.primary = id === null ? [] : [id];
    tag.secondary = tag.secondary.filter((s) => s !== id);
  });
  for (const paper of papers) {
    paper.unmapped = paper.tags.filter((t) => t.primary.length === 0).map((t) => t.partId);
    paper.itemShares = itemSharesFrom(paper.parts, paper.tags);
  }
}
