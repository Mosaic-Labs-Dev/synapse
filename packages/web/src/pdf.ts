// Reads a PDF into text, one string per page.

import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { extractText } from "unpdf";
import {
  CourseInputError,
  extractJson,
  type LlmClient,
  type UploadedDocument,
} from "@synapse/core";

export async function readPdf(path: string): Promise<UploadedDocument> {
  return pdfDocument(basename(path), new Uint8Array(await readFile(path)));
}

export async function pdfDocument(
  name: string,
  bytes: Uint8Array,
  vision?: LlmClient,
): Promise<UploadedDocument> {
  if (vision && !vision.readPdf) {
    throw new CourseInputError("Use an OpenAI model with PDF support or turn off visual reading.");
  }
  // PDF.js can take ownership of the supplied buffer. Keep the original for
  // the provider only when the learner has requested visual reading.
  const { text } = await extractText(vision ? new Uint8Array(bytes) : bytes, {
    mergePages: false,
  }).catch(() => {
    throw new CourseInputError("Check that all PDFs open locally without a password.");
  });
  if (!vision?.readPdf) return { name, pages: text };
  try {
    const withoutText = text.flatMap((page, index) => (page.trim() ? [] : [index + 1]));
    const result = await vision.readPdf(bytes, text.length, withoutText);
    // Backticks in scans (e.g. code samples) are literal JSON string content.
    const reply = extractJson(result.text.replaceAll("`", "\\u0060"));
    return { name, pages: supplement(text, reply) };
  } catch {
    // A provider error can include input or model output. Never echo either.
    throw new CourseInputError(
      "Could not read every PDF page. Check model support and scan quality, split long or large PDFs, or turn off visual reading.",
    );
  }
}

// An exact page match prevents a truncated or reordered reply from moving
// diagrams between pages. A transcription remains a model interpretation.
function supplement(original: string[], reply: unknown): string[] {
  if (!reply || typeof reply !== "object" || !("pages" in reply)) throw new Error("Missing pages");
  const pages: unknown = reply.pages;
  if (!Array.isArray(pages) || pages.length !== original.length)
    throw new Error("Page count mismatch");
  return original.map((text, index) => {
    const entry: unknown = pages[index];
    if (
      !entry ||
      typeof entry !== "object" ||
      !("page" in entry) ||
      entry.page !== index + 1 ||
      !("kind" in entry) ||
      !("notes" in entry) ||
      typeof entry.notes !== "string"
    )
      throw new Error("Invalid page");
    const notes = entry.notes.trim();
    if (entry.kind === "visual" && notes)
      return [text, "[Model transcription]\n" + notes].filter(Boolean).join("\n");
    if (!notes && entry.kind === (text.trim() ? "text" : "blank")) return text;
    throw new Error("Unclear or missing content");
  });
}
