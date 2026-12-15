// Reads a PDF into text, one string per page.

import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { extractText, getDocumentProxy } from "unpdf";
import type { UploadedDocument } from "@synapse/core";

export async function readPdf(path: string): Promise<UploadedDocument> {
  const pdf = await getDocumentProxy(new Uint8Array(await readFile(path)));
  const { text } = await extractText(pdf, { mergePages: false });
  return { name: basename(path), pages: text };
}
