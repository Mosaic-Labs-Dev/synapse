// Figures from course material in questions (#159).
//
// A figure is a page image from a file an item cites as its source, kept
// with its file and page. The app renders the pages (core never renders
// PDFs, as in #44). When the student's model reads images, the generator sees
// the figures and decides whether the question needs one: that judgement is
// the model's, and how well it makes it is unverified.

import { z } from "zod";
import { completeJson } from "../llm/json.js";
import type { LlmClient, LlmImage, LlmRequest } from "../llm/llm.js";
import type { Item } from "../map/types.js";
import { loadPrompt, promptRef } from "../prompts/prompts.js";
import { generateShortAnswer, prepareShortAnswer } from "./short-answer.js";

// The prompt text is in packages/core/prompts/figures.v1.txt.
const PROMPT = loadPrompt("figures", 1);

/** A page image from course material, with where it came from. */
export interface Figure {
  /** `<file name>#<page>`, unique per page. */
  id: string;
  fileName: string;
  /** Page number, counting from 1. */
  page: number;
  image: LlmImage;
}

/** Looks up the app's rendered image of a page, or undefined if there is none. */
export type PageImageLookup = (fileName: string, page: number) => LlmImage | undefined;

/** The figures on the pages the items cite, each page once, in item and page order. */
export function figuresForItems(items: readonly Item[], pageImage: PageImageLookup): Figure[] {
  const figures = new Map<string, Figure>();
  for (const item of items) {
    if (!item.source) continue;
    for (const page of item.source.pages) {
      const id = `${item.source.fileName}#${page}`;
      if (figures.has(id)) continue;
      const image = pageImage(item.source.fileName, page);
      if (image) figures.set(id, { id, fileName: item.source.fileName, page, image });
    }
  }
  return [...figures.values()];
}

/** The request for a short answer that may use one of `figures`. */
export function prepareShortAnswerWithFigures(items: readonly Item[], figures: readonly Figure[]) {
  if (figures.length === 0) throw new Error("Expected at least one figure");
  const ids = new Set(figures.map((f) => f.id));
  if (ids.size !== figures.length) throw new Error("Expected distinct figure IDs");
  const base = prepareShortAnswer(items);
  const schema = z
    .strictObject({ question: base.schema, figureId: z.string().nullable() })
    .refine(({ figureId }) => figureId === null || ids.has(figureId), "Use a given figure ID");
  const request: LlmRequest = {
    system: `${base.request.system}\n\n${PROMPT.text}`,
    messages: [
      {
        role: "user",
        content: JSON.stringify({
          items: JSON.parse(base.request.messages[0]!.content),
          figures: figures.map(({ id, fileName, page }) => ({ id, fileName, page })),
        }),
        images: figures.map((f) => f.image),
      },
    ],
  };
  return { request, schema, prompts: [...base.prompts, promptRef(PROMPT)] };
}

/**
 * A private short-answer draft and the figure it uses, or null. Without
 * figures, or with a model that can't read images, this is the plain draft.
 */
export async function generateShortAnswerWithFigures(
  llm: LlmClient,
  items: readonly Item[],
  figures: readonly Figure[],
) {
  if (figures.length === 0 || !llm.supportsImages) {
    return { question: await generateShortAnswer(llm, items), figure: null };
  }
  const { request, schema } = prepareShortAnswerWithFigures(items, figures);
  const reply = await completeJson(llm, request, schema);
  return {
    question: reply.question,
    figure: figures.find((f) => f.id === reply.figureId) ?? null,
  };
}
