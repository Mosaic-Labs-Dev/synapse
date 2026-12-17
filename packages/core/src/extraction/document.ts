import type { LlmClient, LlmImage } from "../llm/llm.js";

/** One uploaded file, as text, before we know what kind it is. */
export interface UploadedDocument {
  /** The file name, as the student uploaded it. */
  name: string;
  /** Text of each page, in order. A page with no text (a scan or a diagram) is "". */
  pages: string[];
  /**
   * An image of each page with no text, by page index, where the app could
   * render one (#44); null or missing for every other page. Core never
   * renders PDFs: how pages become images is open (#360).
   */
  pageImages?: readonly (LlmImage | null | undefined)[];
}

/**
 * Whether a page has any text. The test is "any non-space character", as in
 * classification's page count; whether a stray page number or header should
 * still count as no text is open (#359).
 */
export function pageHasText(page: string): boolean {
  return page.trim().length > 0;
}

/**
 * The images to send for the given pages: only pages with no text that have
 * an image, and only to a client that reads images. Otherwise none, and the
 * model sees the page as empty, as before.
 */
export function imagesForPages(
  llm: LlmClient,
  doc: UploadedDocument,
  pageIndexes: readonly number[],
): Map<number, LlmImage> {
  const images = new Map<number, LlmImage>();
  if (!llm.supportsImages || !doc.pageImages) return images;
  for (const i of pageIndexes) {
    const image = doc.pageImages[i];
    if (image && !pageHasText(doc.pages[i] ?? "")) images.set(i, image);
  }
  return images;
}

/** Page text for a prompt, marking pages whose image is attached in page order. */
export function pageListing(
  pages: readonly string[],
  images: ReadonlyMap<number, LlmImage>,
  first = 0,
): string {
  return pages
    .map((text, offset) => {
      const i = first + offset;
      return images.has(i)
        ? `--- page ${i + 1} (no text; image attached) ---`
        : `--- page ${i + 1} ---\n${text}`;
    })
    .join("\n");
}

/** The attached images in page order, for `LlmMessage.images`. */
export function orderedImages(images: ReadonlyMap<number, LlmImage>): LlmImage[] {
  return [...images].sort(([a], [b]) => a - b).map(([, image]) => image);
}
