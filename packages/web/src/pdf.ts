// Reads a PDF into text, one string per page.

import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { extractText, getDocumentProxy } from "unpdf";
import type { UploadedDocument } from "@vanilla/core";

export async function readPdf(path: string): Promise<UploadedDocument> {
  return pdfDocument(basename(path), new Uint8Array(await readFile(path)));
}

export async function pdfDocument(name: string, bytes: Uint8Array): Promise<UploadedDocument> {
  const pdf = await getDocumentProxy(bytes);
  const { text } = await extractText(pdf, { mergePages: false });
  return { name, pages: text };
}
