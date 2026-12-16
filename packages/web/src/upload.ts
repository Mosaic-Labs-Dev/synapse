import type { File } from "node:buffer";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import type { Hono } from "hono";
import { stream } from "hono/streaming";
import {
  CourseInputError,
  emptyMap,
  extractMap,
  ExtractionCheckpoints,
  initialCourse,
  openDatabase,
  TutorLog,
  type CheckpointStore,
  type Embedder,
  type ExtractedCourse,
  type LlmClient,
  type Tunables,
  type UploadedDocument,
} from "@synapse/core";
import { selectFiles } from "./archive.js";
import { pdfDocument } from "./pdf.js";

export interface Upload {
  writer: ReturnType<typeof initialCourse>;
  embedder: Embedder | null;
  /** Finished extraction steps, kept apart from the course so a retry resumes (#137). */
  checkpoints?: CheckpointStore;
}

export function localUpload(dir: string): Upload {
  // Open the store on first use, so a status-only visit creates no file.
  let store: Promise<ExtractionCheckpoints> | undefined;
  const open = () => {
    if (!store) {
      store = mkdir(dir, { recursive: true }).then(() => {
        const db = openDatabase(process.env.SYNAPSE_DB_PATH || join(dir, "synapse.db"));
        return new ExtractionCheckpoints(db, new TutorLog(db).localLearner());
      });
      // Try again on the next use rather than keep a failed open until restart.
      store.catch(() => (store = undefined));
    }
    return store;
  };
  // Reading or writing a checkpoint only saves model calls. If the database is
  // locked by another process or can't be opened, run the step without it
  // rather than fail the upload.
  async function tryStore<T>(use: (s: ExtractionCheckpoints) => Promise<T>, fallback: T) {
    try {
      return await use(await open());
    } catch (error) {
      console.warn("Saved extraction steps are unavailable; continuing without them.", error);
      return fallback;
    }
  }
  // Avoid loading the native embedding runtime on a status-only visit.
  return {
    writer: initialCourse(dir, "dev"),
    checkpoints: {
      get: (key) => tryStore((s) => s.get(key), undefined),
      put: (key, value) => tryStore((s) => s.put(key, value), undefined),
      // A failed delete would leave a rejected reply to be replayed on retry,
      // so it fails the upload instead.
      delete: async (key) => (await open()).delete(key),
    },
    embedder: {
      async embed(texts) {
        const { defaultEmbedder } = await import("./embedder-local.js");
        return defaultEmbedder().embed(texts);
      },
    },
  };
}

async function document(file: File, vision?: LlmClient): Promise<UploadedDocument> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (/\.pdf$/i.test(file.name)) return pdfDocument(file.name, bytes, vision);
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return { name: file.name, pages: text.split("\f") };
  } catch {
    throw new CourseInputError("Choose text files encoded as UTF-8.");
  }
}

// Keep passages, section titles and model-supplied IDs in the local file.
function coverageReport({ uncoveredSections, papers }: ExtractedCourse): string[] {
  const counts = new Map<string, number>();
  for (const { fileName } of uncoveredSections)
    counts.set(fileName, (counts.get(fileName) ?? 0) + 1);
  const warnings = Array.from(counts, ([name, n]) => `Sections without items in ${name} (${n})`);
  for (const { fileName, unmapped, rejectedTags } of papers) {
    if (unmapped.length) warnings.push(`Unmapped parts in ${fileName} (${unmapped.length})`);
    if (rejectedTags.length) warnings.push(`Rejected tags in ${fileName} (${rejectedTags.length})`);
  }
  return warnings;
}

export function mountUpload(
  app: Hono,
  { writer, embedder, checkpoints }: Upload,
  llm: LlmClient | null,
  tunables: Tunables,
) {
  const reviews = new Map<string, (answer: unknown) => void>();
  app.use("/api/upload/*", async (c, next) => {
    // The web app is bound to loopback. A different site must not spend the
    // configured key by submitting a cross-origin form to a local server.
    const url = new URL(c.req.url);
    if (!["localhost", "127.0.0.1"].includes(url.hostname) || c.req.header("origin") !== url.origin)
      return c.text("Use the local page to upload.", 403);
    c.header("Cache-Control", "no-store");
    await next();
  });

  app.post("/api/upload/review/:id", async (c) => {
    const id = c.req.param("id");
    const answer: unknown = await c.req.json().catch(() => null);
    const reply = reviews.get(id);
    if (!reply) return c.text("This review is no longer active.", 409);
    reviews.delete(id);
    reply(answer);
    return c.body(null, 204);
  });

  app.post("/api/upload/course", async (c) => {
    if (!llm) return c.text("Configure a model before uploading.", 503);
    try {
      await writer.checkAvailable();
    } catch (error) {
      return error instanceof CourseInputError
        ? c.text(error.message, 409)
        : c.text("Check the local data directory.", 500);
    }
    const form = await c.req.formData().catch(() => null);
    if (!form) return c.text("Choose the course files again.", 400);
    const profile = form.get("profile") ?? "";
    if (typeof profile !== "string") return c.text("Use text for your introduction.", 400);
    c.header("Content-Type", "application/x-ndjson");
    return stream(c, async (out) => {
      const guard = () => {
        if (out.aborted || c.req.raw.signal.aborted) throw new Error("Disconnected");
      };
      async function send(event: object) {
        guard();
        await out.writeln(JSON.stringify(event));
        guard();
      }
      // A review belongs to this response only. No extracted material or
      // confirmation supplied by a different upload is replayed.
      async function review(data: object) {
        const id = randomUUID();
        let resolve!: (answer: unknown) => void;
        const promise = new Promise<unknown>((done) => {
          resolve = done;
        });
        const cancel = () => resolve(null);
        reviews.set(id, resolve);
        out.onAbort(cancel);
        c.req.raw.signal.addEventListener("abort", cancel);
        try {
          await send({ review: id, ...data });
          const answer = await promise;
          guard();
          if (answer === null) throw new CourseInputError("Upload cancelled.");
          return answer;
        } finally {
          c.req.raw.signal.removeEventListener("abort", cancel);
          reviews.delete(id);
        }
      }
      try {
        const { selected, skipped } = await selectFiles(form.getAll("files"));
        await send({ step: "read", skipped });
        if (!selected.length)
          throw new CourseInputError(
            "Choose text-based PDFs or UTF-8 text files, directly or in a ZIP.",
          );
        const files: UploadedDocument[] = [];
        const vision = form.get("vision") === "yes" ? llm : undefined;
        for (const file of selected) {
          guard();
          files.push(await document(file, vision));
        }
        // A folder can contain a full term of lectures. Let the core schedule
        // independent steps but only spend on one model call at a time.
        // On failure or disconnection, don't dispatch the rest of the queue.
        let tail: Promise<unknown> = Promise.resolve();
        let stopped = false;
        const serial: LlmClient = {
          complete(request) {
            const reply = tail.then(() => {
              guard();
              if (stopped) throw new Error("Upload stopped");
              return llm.complete(request);
            });
            tail = reply;
            return reply;
          },
        };
        try {
          await extractMap(serial, files, emptyMap(), {
            tunables,
            embedder,
            ...(checkpoints ? { checkpoints } : {}),
            progress: (step) => send({ step }),
            confirmFiles: (choices, gaps) => review({ choices, gaps }),
            confirmInferred: async (syllabus) =>
              (await review({ topics: syllabus.topics.map((t) => t.title) })) === true,
            async save(course) {
              await send({ step: "save" });
              await writer.save(course, profile.trim() || undefined);
              await send({ done: true, warnings: coverageReport(course) });
            },
          });
        } finally {
          stopped = true;
        }
      } catch (error) {
        if (!out.aborted && !c.req.raw.signal.aborted)
          await out.writeln(
            JSON.stringify({
              error:
                error instanceof CourseInputError
                  ? error.message
                  : error && typeof error === "object" && "status" in error && error.status === 429
                    ? "Your provider reached a usage limit. Check your quota or retry later."
                    : "Could not finish this step. Check the files, model and local storage.",
            }),
          );
      }
    });
  });
}
