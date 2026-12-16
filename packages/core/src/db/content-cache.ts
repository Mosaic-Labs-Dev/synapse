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
import { LessonSpec } from "../questions/text-lesson.js";
import { Question, QuestionSpec, type RubricPart } from "../queue/types.js";
import { AttemptStore } from "./attempt-store.js";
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

export type CachedContent =
  | { kind: "question"; spec: QuestionSpec; difficulty: number | null }
  | { kind: "lesson"; spec: LessonSpec; difficulty: number | null };

/** What may be displayed or sent to a tool: no rubric and no correct option. */
export type DisplayContent =
  | { kind: "question"; question: Omit<QuestionSpec, "rubric" | "correctOption"> }
  | {
      kind: "lesson";
      lesson: Omit<LessonSpec, "check"> & { check: Omit<QuestionSpec, "rubric" | "correctOption"> };
    };

/** Read only by the marker. */
export type AnswerKey = { rubric: RubricPart[]; correctOption?: number };

export type CacheHit = { id: string; display: DisplayContent };

type Row = { id: string; kind: "question" | "lesson"; spec: string; difficulty: number | null };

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

function withoutKey(spec: QuestionSpec): Omit<QuestionSpec, "rubric" | "correctOption"> {
  // Copy only the fields a learner may see, so a new answer-key field can't leak.
  const { rubric: _rubric, ...rest } = spec;
  if (rest.format === "multiple-choice") {
    const { correctOption: _correct, ...shown } = rest;
    return shown;
  }
  return rest;
}

function parseSpec(kind: Row["kind"], json: string): QuestionSpec | LessonSpec {
  const value: unknown = JSON.parse(json);
  return kind === "question" ? QuestionSpec.parse(value) : LessonSpec.parse(value);
}

function display(kind: Row["kind"], spec: QuestionSpec | LessonSpec): DisplayContent {
  if (kind === "question") return { kind, question: withoutKey(spec as QuestionSpec) };
  const lesson = spec as LessonSpec;
  return { kind, lesson: { ...lesson, check: withoutKey(lesson.check) } };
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

  constructor(private readonly db: DatabaseSync) {
    this.attempts = new AttemptStore(db);
  }

  /** Store prepared content under its key. Returns the entry ID. */
  put(learnerId: string, keyInput: ContentKey, content: CachedContent): string {
    const key = ContentKey.parse(keyInput);
    const spec =
      content.kind === "question"
        ? QuestionSpec.parse(content.spec)
        : LessonSpec.parse(content.spec);
    const difficulty = Question.shape.difficulty.parse(content.difficulty);
    checkFits(key, { ...content, spec } as CachedContent);
    const id = uuidv7();
    const now = utcNow();
    this.db
      .prepare(
        `INSERT INTO content_cache
           (id, learner_id, kind, item_ids, format, origin, paper_part_id, generator_version,
            spec, difficulty, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        now,
        now,
      );
    return id;
  }

  /** The oldest unshown entry for this learner and key, for display. */
  find(learnerId: string, keyInput: ContentKey): CacheHit | undefined {
    const row = this.findRow(learnerId, ContentKey.parse(keyInput));
    if (!row) return undefined;
    return { id: row.id, display: display(row.kind, parseSpec(row.kind, row.spec)) };
  }

  /** Use an unshown entry if there is one; otherwise generate, store and use the new one. */
  async prepare(
    learnerId: string,
    keyInput: ContentKey,
    generate: () => Promise<CachedContent>,
  ): Promise<CacheHit> {
    const hit = this.find(learnerId, keyInput);
    if (hit) return hit;
    const content = await generate();
    const id = this.put(learnerId, keyInput, content);
    const stored = this.find(learnerId, keyInput);
    if (stored?.id !== id) throw new Error("Expected the stored entry to be found");
    return stored;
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
          `SELECT id, kind, spec, difficulty FROM content_cache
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
        "SELECT id, kind, spec, difficulty FROM content_cache WHERE learner_id = ? AND id = ?",
      )
      .get(learnerId, entryId) as Row | undefined;
    if (!row) throw new Error("No entry with this ID for this learner");
    const spec = parseSpec(row.kind, row.spec);
    const question = row.kind === "question" ? (spec as QuestionSpec) : (spec as LessonSpec).check;
    return question.format === "multiple-choice"
      ? { rubric: question.rubric, correctOption: question.correctOption }
      : { rubric: question.rubric };
  }

  private findRow(learnerId: string, key: z.output<typeof ContentKey>): Row | undefined {
    return this.db
      .prepare(
        `SELECT id, kind, spec, difficulty FROM content_cache
         WHERE learner_id = ? AND kind = ? AND format = ? AND origin = ?
           AND paper_part_id IS ? AND generator_version = ? AND item_ids = ?
           AND shown_at IS NULL
         ORDER BY id LIMIT 1`,
      )
      .get(
        learnerId,
        key.kind,
        key.format,
        key.origin.type,
        key.origin.type === "isomorph" ? key.origin.paperPartId : null,
        key.generatorVersion,
        JSON.stringify(key.itemIds),
      ) as Row | undefined;
  }
}
