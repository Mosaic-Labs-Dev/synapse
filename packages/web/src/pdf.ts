// Reads a PDF into text, one string per page. Pages with no text, such as
// scans, are also rendered to images so a model that reads images can see them
// (#44).

import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { extractText, getDocumentProxy, renderPageAsImage } from "unpdf";
import { pageHasText, type LlmImage, type UploadedDocument } from "@vanilla/core";

export async function readPdf(path: string): Promise<UploadedDocument> {
  return pdfDocument(basename(path), new Uint8Array(await readFile(path)));
}

export async function pdfDocument(name: string, bytes: Uint8Array): Promise<UploadedDocument> {
  // extractText may detach the buffer it is given, so keep a copy to render from.
  const pdf = await getDocumentProxy(bytes.slice());
  const { text } = await extractText(pdf, { mergePages: false });
  const blank = text.flatMap((page, i) => (pageHasText(page) ? [] : [i + 1]));
  if (!blank.length) return { name, pages: text };
  const images = await renderPages(bytes, blank);
  if (!images) return { name, pages: text };
  return { name, pages: text, pageImages: text.map((_, i) => images.get(i + 1) ?? null) };
}

/**
 * PNG images of the given 1-based pages, or undefined when no renderer is
 * available. The renderer is unpdf with the native @napi-rs/canvas package;
 * which renderer to use is open (#360, #754). Pages render at unpdf's default
 * scale; the resolution a model needs is open too (#359).
 */
export async function renderPages(
  bytes: Uint8Array,
  pages: readonly number[],
): Promise<Map<number, LlmImage> | undefined> {
  let canvas: typeof import("@napi-rs/canvas");
  try {
    canvas = await import("@napi-rs/canvas");
  } catch {
    console.warn("No PDF page renderer is installed; pages without text are skipped.");
    return undefined;
  }
  const images = new Map<number, LlmImage>();
  // One document for all pages; unpdf renders from its own copy of the bytes.
  const pdf = await getDocumentProxy(bytes.slice());
  for (const page of pages) {
    try {
      const png = await renderPageAsImage(pdf, page, { canvasImport: async () => canvas });
      images.set(page, { mediaType: "image/png", data: Buffer.from(png).toString("base64") });
    } catch (error) {
      // A page that fails to render is left as text only.
      console.warn(`Could not render page ${page}.`, error);
    }
  }
  return images;
}
