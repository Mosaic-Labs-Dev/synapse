// Generated questions and lessons kept per learner, so the student's model
// doesn't pay to generate the same content twice (#150, ADR-0016, ADR-0124).
//
// An entry is found by its key: learner, sorted distinct item IDs, format,
// origin and generator version. Showing an entry records a new question row
// with a new ID (ADR-0093) and marks the entry shown. A shown entry is never
// served again (#430; human review in #447).

import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { PromptRefs } from "../prompts/prompts.js";
import { LessonSpec } from "../questions/text-lesson.js";
import { Question, QuestionSpec, type NumericalRubricPart } from "../queue/types.js";
import { AttemptStore } from "./attempt-store.js";
import { storedPrompts } from "./stored-question.js";
import { utcNow, uuidv7 } from "./ids.js";

const nonBlank = z.string().regex(/\S/, "Expected non-blank text");

export const ContentKey = z
  .strictObject({
    kind: z.enum(["question", "lesson"]),
    itemIds: z.array(nonBlank).min(1),
    format: nonBlank,
    origin: z.discriminatedUnion("type", [
      z.strictObject({ type: z.literal("generated") }),
      z.strictObject({ type: z.literal("isomorph"), paperPartId: nonBlank }),
    ]),
    generatorVersion: nonBlank,
  })
  .transform((key) => ({ ...key, itemIds: [...new Set(key.itemIds)].sort() }));
export type ContentKey = z.input<typeof ContentKey>;

/**
 * `prompts` names the prompt files that wrote the content (#595), for example
 * SHORT_ANSWER_PROMPTS or TEXT_LESSON_PROMPTS. Leave it out for content that did
 * not come from a prompt file.
 */
export type CachedContent =
  | { kind: "question"; spec: QuestionSpec; difficulty: number | null; prompts?: PromptRefs }
  | { kind: "lesson"; spec: LessonSpec; difficulty: number | null; prompts?: PromptRefs };

/** A question as it may be displayed or sent to a tool: no rubric and no correct option. */
export type DisplayQuestion = {
  version?: 1;
  answerType?: string;
  format: QuestionSpec["format"];
  prompt: string;
  itemIds: string[];
  options?: string[];
};

/** A lesson as it may be displayed: its check carries no answer key. */
export type DisplayLesson = {
  version: 1;
  format: "text";
  itemId: string;
  prerequisites: LessonSpec["prerequisites"];
  learnTogether: string[];
  text: string;
  check: DisplayQuestion;
};

/** What may be displayed or sent to a tool. */
export type DisplayContent =
  { kind: "question"; question: DisplayQuestion } | { kind: "lesson"; lesson: DisplayLesson };

/** Read only by the marker. A numerical part keeps its rule (ADR-0099). */
export type AnswerKey = {
  rubric: NumericalRubricPart[];
  correctOption?: number;
  expectedLatex?: string;
};

/**
 * An unshown entry. `difficulty` is its stored C4 estimate (ADR-0093), so a
 * caller can choose among entries by difficulty before showing one (ADR-0124).
 */
export type CacheHit = { id: string; difficulty: number | null; display: DisplayContent };

type Row = {
  id: string;
  kind: "question" | "lesson";
  spec: string;
  difficulty: number | null;
  prompts: string | null;
};

/**
 * The generator version: a digest of everything that changes what the generator
 * would write for the same key. Pass the exact instructions sent to the model,
 * the spec schema version, the student's model ID and the content of the items
 * as sent to the model. Target difficulty is not part of it (ADR-0124).
 */
export function generatorVersion(input: {
  instructions: string;
  schemaVersion: number;
  model: string;
  items: readonly unknown[];
}): string {
  const canonical = JSON.stringify([
    input.instructions,
    input.schemaVersion,
    input.model,
    input.items,
  ]);
  return `sha256:${createHash("sha256").update(canonical).digest("hex")}`;
}

function displayQuestion(spec: QuestionSpec): DisplayQuestion {
  // Copy only the fields a learner may see, so a new answer-key field can't leak.
  const shown: DisplayQuestion = {
    format: spec.format,
    prompt: spec.prompt,
    itemIds: [...spec.itemIds],
  };
  if (spec.version !== undefined) shown.version = spec.version;
  if (spec.answerType !== undefined) shown.answerType = spec.answerType;
  if (spec.format === "multiple-choice") shown.options = [...spec.options];
  return shown;
}

function displayLesson(lesson: LessonSpec): DisplayLesson {
  return {
    version: lesson.version,
    format: lesson.format,
    itemId: lesson.itemId,
    prerequisites: lesson.prerequisites,
    learnTogether: [...lesson.learnTogether],
    text: lesson.text,
    check: displayQuestion(lesson.check),
  };
}

function parseSpec(kind: Row["kind"], json: string): QuestionSpec | LessonSpec {
  const value: unknown = JSON.parse(json);
  return kind === "question" ? QuestionSpec.parse(value) : LessonSpec.parse(value);
}

function display(kind: Row["kind"], spec: QuestionSpec | LessonSpec): DisplayContent {
  if (kind === "question") return { kind, question: displayQuestion(spec as QuestionSpec) };
  return { kind, lesson: displayLesson(spec as LessonSpec) };
}

function hit(row: Row): CacheHit {
  return {
    id: row.id,
    difficulty: row.difficulty,
    display: display(row.kind, parseSpec(row.kind, row.spec)),
  };
}

function checkFits(key: z.output<typeof ContentKey>, content: CachedContent) {
  if (key.kind !== content.kind) throw new Error("Content kind must match the key");
  const ids =
    content.kind === "question" ? [...new Set(content.spec.itemIds)].sort() : [content.spec.itemId];
  if (JSON.stringify(ids) !== JSON.stringify(key.itemIds)) {
    throw new Error("Content items must match the key");
  }
  if (content.spec.format !== key.format) throw new Error("Content format must match the key");
}

export class ContentCache {
  private readonly attempts: AttemptStore;
  /** Generations under way in this process, by learner and key (#604). */
  private readonly pending = new Map<string, Promise<CacheHit>>();

  constructor(private readonly db: DatabaseSync) {
    this.attempts = new AttemptStore(db);
  }

  /** Store prepared content under its key. Returns the entry ID. */
  put(learnerId: string, keyInput: ContentKey, content: CachedContent): string {
    return this.insert(learnerId, keyInput, content).id;
  }

  private insert(learnerId: string, keyInput: ContentKey, content: CachedContent): CacheHit {
    const key = ContentKey.parse(keyInput);
    const spec =
      content.kind === "question"
        ? QuestionSpec.parse(content.spec)
        : LessonSpec.parse(content.spec);
    const difficulty = Question.shape.difficulty.parse(content.difficulty);
    const prompts = content.prompts === undefined ? null : PromptRefs.parse(content.prompts);
    checkFits(key, { ...content, spec } as CachedContent);
    const id = uuidv7();
    const now = utcNow();
    this.db
      .prepare(
        `INSERT INTO content_cache
           (id, learner_id, kind, item_ids, format, origin, paper_part_id, generator_version,
            spec, difficulty, prompts, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        learnerId,
        key.kind,
        JSON.stringify(key.itemIds),
        key.format,
        key.origin.type,
        key.origin.type === "isomorph" ? key.origin.paperPartId : null,
        key.generatorVersion,
        JSON.stringify(spec),
        difficulty,
        prompts === null ? null : JSON.stringify(prompts),
        now,
        now,
      );
    return { id, difficulty, display: display(key.kind, spec) };
  }

  /**
   * The first unshown entry for this learner and key in `list` order, for display.
   * Entries stored in the same millisecond come back in no set order.
   */
  find(learnerId: string, keyInput: ContentKey): CacheHit | undefined {
    return this.list(learnerId, keyInput)[0];
  }

  /**
   * Every unshown entry for this learner and key, so a caller can choose by difficulty.
   * Sorted by UUIDv7 `id`, which orders by creation time to the millisecond only: entries
   * stored in the same millisecond come back in no set order (`uuidv7` in ids.ts).
   */
  list(learnerId: string, keyInput: ContentKey): CacheHit[] {
    return this.findRows(learnerId, ContentKey.parse(keyInput)).map(hit);
  }

  /** Use an unshown entry if there is one; otherwise generate, store and use the new one. */
  async prepare(
    learnerId: string,
    keyInput: ContentKey,
    generate: () => Promise<CachedContent>,
  ): Promise<CacheHit> {
    const key = ContentKey.parse(keyInput);
    const [row] = this.findRows(learnerId, key);
    if (row) return hit(row);
    // An overlapping call for the same learner and key waits for the generation
    // already under way instead of paying for a second one (#604). This covers
    // one process only; another process sharing the file may still generate too.
    const slot = JSON.stringify([learnerId, key]);
    const running = this.pending.get(slot);
    if (running) return running;
    const generation = (async () => {
      try {
        return this.insert(learnerId, keyInput, await generate());
      } finally {
        this.pending.delete(slot);
      }
    })();
    this.pending.set(slot, generation);
    return generation;
  }

  /**
   * Show an entry: record its question (a lesson's worded check) as a new
   * question row and mark the entry shown, together. Fails if it was shown before.
   */
  show(learnerId: string, entryId: string): { questionId: string; display: DisplayContent } {
    this.db.exec("SAVEPOINT show_content");
    try {
      const row = this.db
        .prepare(
          `SELECT id, kind, spec, difficulty, prompts FROM content_cache
           WHERE learner_id = ? AND id = ? AND shown_at IS NULL`,
        )
        .get(learnerId, entryId) as Row | undefined;
      if (!row) throw new Error("No unshown entry with this ID for this learner");
      const spec = parseSpec(row.kind, row.spec);
      const question =
        row.kind === "question" ? (spec as QuestionSpec) : (spec as LessonSpec).check;
      const questionId = this.attempts.addGeneratedQuestion(learnerId, {
        spec: question,
        difficulty: row.difficulty,
        prompts: storedPrompts(row.prompts) ?? undefined,
      });
      const now = utcNow();
      const result = this.db
        .prepare(
          `UPDATE content_cache SET shown_question_id = ?, shown_at = ?, updated_at = ?
           WHERE learner_id = ? AND id = ? AND shown_at IS NULL`,
        )
        .run(questionId, now, now, learnerId, entryId);
      if (result.changes !== 1) throw new Error("Entry was shown concurrently");
      this.db.exec("RELEASE show_content");
      return { questionId, display: display(row.kind, spec) };
    } catch (error) {
      this.db.exec("ROLLBACK TO show_content; RELEASE show_content");
      throw error;
    }
  }

  /** The answer key, for the marker only. */
  answerKey(learnerId: string, entryId: string): AnswerKey {
    const row = this.db
      .prepare(
        "SELECT id, kind, spec, difficulty, prompts FROM content_cache WHERE learner_id = ? AND id = ?",
      )
      .get(learnerId, entryId) as Row | undefined;
    if (!row) throw new Error("No entry with this ID for this learner");
    const spec = parseSpec(row.kind, row.spec);
    const question = row.kind === "question" ? (spec as QuestionSpec) : (spec as LessonSpec).check;
    if (question.answerType === "expression") {
      return { rubric: question.rubric, expectedLatex: question.expectedLatex };
    }
    return question.format === "multiple-choice"
      ? { rubric: question.rubric, correctOption: question.correctOption }
      : { rubric: question.rubric };
  }

  /**
   * The prompt files that wrote an entry, or null when it did not come from one.
   * The question row recorded by `show` carries the same list.
   */
  prompts(learnerId: string, entryId: string): PromptRefs | null {
    const row = this.db
      .prepare("SELECT prompts FROM content_cache WHERE learner_id = ? AND id = ?")
      .get(learnerId, entryId) as { prompts: string | null } | undefined;
    if (!row) throw new Error("No entry with this ID for this learner");
    return storedPrompts(row.prompts);
  }

  private findRows(learnerId: string, key: z.output<typeof ContentKey>): Row[] {
    return this.db
      .prepare(
        `SELECT id, kind, spec, difficulty, prompts FROM content_cache
         WHERE learner_id = ? AND kind = ? AND format = ? AND origin = ?
           AND paper_part_id IS ? AND generator_version = ? AND item_ids = ?
           AND shown_at IS NULL
         ORDER BY id`,
      )
      .all(
        learnerId,
        key.kind,
        key.format,
        key.origin.type,
        key.origin.type === "isomorph" ? key.origin.paperPartId : null,
        key.generatorVersion,
        JSON.stringify(key.itemIds),
      ) as Row[];
  }
}
