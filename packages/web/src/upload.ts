import type { File } from "node:buffer";
import { randomUUID } from "node:crypto";
import type { Hono } from "hono";
import { stream } from "hono/streaming";
import {
  CourseInputError,
  emptyMap,
  extractMap,
  initialCourse,
  type Embedder,
  type LlmClient,
  type Tunables,
  type UploadedDocument,
} from "@synapse/core";
import { pdfDocument } from "./pdf.js";

export interface Upload {
  writer: ReturnType<typeof initialCourse>;
  embedder: Embedder | null;
}

export function localUpload(dir: string): Upload {
  // Avoid loading the native embedding runtime on a status-only visit.
  return {
    writer: initialCourse(dir, "dev"),
    embedder: {
      async embed(texts) {
        const { defaultEmbedder } = await import("./embedder-local.js");
        return defaultEmbedder().embed(texts);
      },
    },
  };
}

async function document(file: string | File): Promise<UploadedDocument> {
  if (typeof file !== "string" && !/[\\/]/.test(file.name)) {
    if (/\.pdf$/i.test(file.name))
      return pdfDocument(file.name, new Uint8Array(await file.arrayBuffer()));
    if (/\.txt$/i.test(file.name)) {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      return { name: file.name, pages: text.split("\f") };
    }
  }
  throw new CourseInputError("Choose text-based PDFs or UTF-8 text files.");
}

export function mountUpload(
  app: Hono,
  { writer, embedder }: Upload,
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
        await send({ step: "read" });
        const files = await Promise.all(form.getAll("files").map(document));
        await extractMap(llm, files, emptyMap(), {
          tunables,
          embedder,
          progress: (step) => send({ step }),
          confirmFiles: (choices, gaps) => review({ choices, gaps }),
          confirmInferred: async (syllabus) =>
            (await review({ topics: syllabus.topics.map((t) => t.title) })) === true,
          async save(course) {
            await send({ step: "save" });
            await writer.save(course);
          },
        });
        await send({ done: true });
      } catch (error) {
        if (!out.aborted && !c.req.raw.signal.aborted)
          await out.writeln(
            JSON.stringify({
              error:
                error instanceof CourseInputError
                  ? error.message
                  : "Could not finish this step. Check the files, model and local storage.",
            }),
          );
      }
    });
  });
}
