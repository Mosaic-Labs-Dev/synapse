import { z } from "zod";
import { activityText, normalized } from "./activity-text.js";

// The extractor can nominate an answer. Only code can construct its prompt.
export const RecallProposal = z.strictObject({
  kind: z.enum(["fact", "constant", "formula"]),
  answer: activityText.regex(/[\p{L}\p{N}]/u),
});
export const Recall = RecallProposal.extend({ cue: activityText });
export type Recall = z.infer<typeof Recall>;

// A positive requirement or a heading immediately introducing the statement.
// Do not infer recall from the topic, notation or a worked example alone.
const directive =
  /^(?:(?:you|students?|learners?|candidates?) (?:must|should) )?(?:memori[sz]e|recall|remember|learn by heart|know by heart|by heart)\b/i;
const heading =
  /^(?:(?:key|required) (facts?|constants?|formulae|formulas?)|(facts?|constants?|formulae|formulas?) to (?:know|recall|memori[sz]e|remember))\b/i;
const multiple = /[;:!?\r\n]|[.,](?!\p{N})|\b(?:and|or|then|also)\b/iu;
const procedure =
  /\b(?:how|why|steps?|methods?|procedures?|explain|understand|derive|calculate|compute|evaluate|apply|solve|prove|show|use|multiply|divide|subtract|add)\b/i;

function makeRecall({ kind, answer }: z.infer<typeof RecallProposal>, passage: string) {
  const title = heading.exec(passage);
  const requirement = title ?? directive.exec(passage);
  if (!requirement) return;
  const category = title?.[1] ?? title?.[2];
  if (category && !category.toLowerCase().startsWith(kind)) return;

  // One named statement, with the entire value on the right. Taking a
  // substring could lose a sign, a decimal, a unit or part of a formula.
  const body = passage.slice(requirement[0].length);
  if (!/^[\s:]/u.test(body)) return;
  const statement = body.replace(/^\s*:?\s*(?:[•*-]\s+)?(?:that\s+)?/iu, "").replace(/\.$/, "");
  const boundary = /\sis\s|:|=/iu.exec(statement);
  if (!boundary || answer !== answer.trim()) return;
  const separator = boundary[0].trim();
  const subject = statement.slice(0, boundary.index).trim();
  const value = statement.slice(boundary.index + boundary[0].length).trim();
  if (value !== answer || /___|\p{Cf}/u.test(statement)) return;
  // A symbol on its own does not identify a target out of context.
  if (!/\p{L}/u.test(subject) || /^\p{L}$|[<>!$\\]/u.test(subject)) return;
  if (/^(?:(?:the|this) )?(?:value|formula|constant|answer|fact|result|it)$/i.test(subject)) return;
  if (multiple.test(subject) || multiple.test(answer) || procedure.test(statement)) return;
  if (kind === "constant" && !/\p{N}/u.test(answer)) return;
  if (kind === "formula" && !statement.includes("=")) return;
  if (/=.*=|^=|=$/u.test(statement) || answer.startsWith("=")) return;

  const name = subject.replace(/^the /, "The ");
  const cue = `Complete from memory. ${name}${separator === ":" ? ":" : " " + separator} ___.`;
  if (!activityText.safeParse(cue).success || normalized(cue).includes(normalized(answer))) return;
  return { kind, cue, answer };
}

/** Recheck stored and requested prompts against the passage. Legacy maps
 * without a proposal stay available for the ordinary teaching and test path. */
export function groundedRecall(value: unknown, passage: string | undefined): Recall | undefined {
  const parsed = Recall.safeParse(value);
  if (!parsed.success || !passage) return;
  const expected = makeRecall(parsed.data, passage);
  if (expected?.cue === parsed.data.cue) return expected;
}

function exactStatement(page: string, passage: string) {
  // A transcription can invent both an instruction and the supporting text.
  const text = page.split("[Model transcription]", 1)[0]!;
  const start = text.indexOf(passage);
  if (start < 0) return false;
  const before = text.slice(0, start);
  const after = text.slice(start + passage.length);
  // A fragment can omit "do not" or a trailing qualification. Require a
  // sentence boundary in addition to the literal match on this page.
  if (!/(?:^|[.!?]\s+|\n[ \t]*(?:[•*-][ \t]+)?)$/u.test(before)) return false;
  if (/\b(?:not|never|avoid|don['’]t)\s*$/iu.test(before)) return false;
  // A heading can be qualified elsewhere on a formula sheet.
  if (
    /\b(?:provided|supplied|given) (?:in|on|during|for|at) (?:the )?exam\b|\b(?:reference|formula(?:e|s)?)\s+(?:sheet|booklet)s?\b/i.test(
      text,
    )
  )
    return false;
  if (
    /\b(?:no need to|not (?:required|necessary) to|don['’]t|do not|never)\s+(?:memori[sz]e|recall|remember|(?:know|learn)\b[^.!?]*?\bby heart)\b/iu.test(
      text,
    )
  )
    return false;
  if (!after.trim()) return true;
  return passage.endsWith(".") ? /^\s/.test(after) : /^\.(?:\s|$)/.test(after);
}

/** Page verification happens before publication, while the text is available. */
export function extractRecall(
  value: unknown,
  passage: string,
  pages: string[],
): Recall | undefined {
  const parsed = RecallProposal.safeParse(value);
  if (!parsed.success || !pages.some((page) => exactStatement(page, passage))) return;
  return makeRecall(parsed.data, passage);
}

// Different lectures may make the same short statement about different
// subjects. The standalone blank has to make sense without the course tree.
export function unambiguousRecalls(
  items: Array<{ id: string; recall?: Recall | undefined; sourceQuote?: string | undefined }>,
) {
  const keys = new Map<string, string | null>();
  const eligible = new Map<string, Recall>();
  for (const item of items) {
    if (!item.recall) continue;
    const recall = groundedRecall(item.recall, item.sourceQuote);
    if (!recall) continue;
    const key = normalized(recall.cue);
    const previous = keys.get(key);
    keys.set(key, previous === undefined || previous === recall.answer ? recall.answer : null);
    eligible.set(item.id, recall);
  }
  for (const [id, card] of eligible) {
    if (keys.get(normalized(card.cue)) === null) eligible.delete(id);
  }
  return eligible;
}
