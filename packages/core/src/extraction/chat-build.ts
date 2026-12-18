// Builds a course in a chat host, where the server cannot call the model
// (ADR-0125, ADR-0144). Each pass reruns the whole extraction against the
// replies gathered so far. The first request without a reply stops the pass
// and is handed to the chat model; its reply is stored and the next pass goes
// further. Prompts are deterministic, so earlier replies are found again.

import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { utcNow, uuidv7 } from "../db/ids.js";
import { LlmOutputError } from "../llm/json.js";
import type { LlmClient, LlmRequest } from "../llm/llm.js";
import { emptyMap } from "../map/types.js";
import type { Tunables } from "../tunables/tunables.js";
import type { UploadedDocument } from "./document.js";
import { extractMap, type ExtractedCourse } from "./extract.js";

/** A model request the chat model should answer. */
export interface PendingRequest {
  id: string;
  request: LlmRequest;
}

export type BuildPass =
  | { status: "needs-model"; pending: PendingRequest[]; answered: number }
  | { status: "built"; items: number; edges: number };

class NeedsModel extends Error {}

export function requestId(request: LlmRequest): string {
  return createHash("sha256").update(JSON.stringify(request)).digest("hex").slice(0, 32);
}

/** Replies stored per learner, keyed by request. */
export class CourseBuildReplies {
  constructor(
    private readonly db: DatabaseSync,
    private readonly learnerId: string,
  ) {}

  get(id: string): string | undefined {
    const row = this.db
      .prepare("SELECT reply FROM course_build_replies WHERE learner_id = ? AND request_hash = ?")
      .get(this.learnerId, id);
    return typeof row?.reply === "string" ? row.reply : undefined;
  }

  /** Saves a reply. A request answered before keeps its first reply. */
  put(id: string, reply: string): void {
    const now = utcNow();
    this.db
      .prepare(
        `INSERT INTO course_build_replies (id, learner_id, request_hash, reply, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (learner_id, request_hash) DO NOTHING`,
      )
      .run(uuidv7(), this.learnerId, id, reply, now, now);
  }

  /** Forgets replies, so their requests are asked again. */
  forget(ids: string[]): void {
    const remove = this.db.prepare(
      "DELETE FROM course_build_replies WHERE learner_id = ? AND request_hash = ?",
    );
    for (const id of ids) remove.run(this.learnerId, id);
  }

  count(): number {
    const row = this.db
      .prepare("SELECT COUNT(*) AS n FROM course_build_replies WHERE learner_id = ?")
      .get(this.learnerId);
    return Number(row?.n ?? 0);
  }
}

/**
 * Runs one pass. Returns the requests still waiting for the chat model, at
 * most `limit`, or saves the course through `save` when every step is done.
 * File choices and an inferred syllabus are accepted as proposed.
 */
export async function buildCoursePass(
  documents: UploadedDocument[],
  replies: CourseBuildReplies,
  save: (course: ExtractedCourse) => Promise<void>,
  options: { tunables?: Tunables; limit?: number } = {},
  retried = false,
): Promise<BuildPass> {
  const pending = new Map<string, PendingRequest>();
  const served: string[] = [];
  const llm: LlmClient = {
    async complete(request) {
      const id = requestId(request);
      const reply = replies.get(id);
      if (reply !== undefined) {
        served.push(id);
        return { text: reply };
      }
      pending.set(id, { id, request });
      throw new NeedsModel();
    },
  };
  try {
    const map = await extractMap(llm, documents, emptyMap(), {
      embedder: null,
      ...(options.tunables ? { tunables: options.tunables } : {}),
      confirmFiles: async (choices) => choices,
      confirmInferred: async () => true,
      save,
    });
    return { status: "built", items: map.items.length, edges: map.edges.length };
  } catch (error) {
    if (!pending.size && error instanceof LlmOutputError && !retried) {
      // Both tries of one request were unusable. Forget them and ask again.
      replies.forget(served.slice(-2));
      return buildCoursePass(documents, replies, save, options, true);
    }
    if (!pending.size) throw error;
    // Let requests started in parallel with the first one register too.
    await new Promise((resolve) => setTimeout(resolve, 0));
    return {
      status: "needs-model",
      pending: [...pending.values()].slice(0, options.limit ?? 3),
      answered: replies.count(),
    };
  }
}
