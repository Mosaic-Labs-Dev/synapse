import { createHash } from "node:crypto";
import { containsMarkingField } from "../queue/visible.js";
import type { CourseMap } from "./types.js";

function normalized(text: string) {
  return text.replace(/\s+/gu, " ").trim().toLowerCase();
}

/** Read-only source comparison, in map order. Never read assessment material
 * or mutate the model. The token binds a position to the same learner and snapshot.
 * It detects changes, not authorisation. Only the local adapter can choose a learner. */
export function courseExamples(learner: string, map: CourseMap) {
  const snapshot = createHash("sha256").update(JSON.stringify([learner, map.items]));
  const examples = map.items.flatMap(({ exampleQuestion, sourceQuote, source }, index) => {
    const prompt = exampleQuestion?.trim();
    if (!prompt || !sourceQuote?.trim() || !source?.fileName.trim() || !source.pages.length)
      return [];
    if (
      containsMarkingField(prompt) ||
      containsMarkingField(sourceQuote) ||
      normalized(prompt).includes(normalized(sourceQuote))
    )
      return [];
    const token = snapshot.copy().update(String(index)).digest("hex");
    return [{ token, prompt, sourceQuote, source }];
  });

  return {
    next(after?: string) {
      const cursor = after === undefined ? -1 : examples.findIndex((e) => e.token === after);
      if (after !== undefined && cursor < 0) return null;
      const item = examples[cursor + 1];
      return item ? { token: item.token, prompt: item.prompt } : { done: true as const };
    },
    compare(token: string, answer: string) {
      if (!answer.trim()) return null;
      const item = examples.find((e) => e.token === token);
      if (!item) return null;
      const { fileName, pages } = item.source;
      return { quote: item.sourceQuote, fileName, pages: [...pages] };
    },
  };
}
