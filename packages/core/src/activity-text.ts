import { z } from "zod";
import { containsMarkingField } from "./queue/visible.js";

export const localPath = /(?:^|[\s"'(])(?:file:\/|[a-z]:[\\/]|\\\\[^\\\s]+\\|\/[^/\s]+\/)/i;
export const courseText = z
  .string()
  .regex(/\S/)
  .refine((s) => !localPath.test(s) && !containsMarkingField(s));

// Screen common leaks and malformed drafts. The UI must still treat all
// displayed values as untrusted text, even after this check.
const markup = /<\/?[a-z][\w-]*(?:\s[^<>=]*=[^<>]*)?\/?>|```|\]\([^)]+\)/i;
const link = /https?:\/\/|javascript:|data:\w+\/|\\(?:href|url|includegraphics|html\w+)\b/i;
const overrides = [
  /\bignore (?:all |any )?(?:previous |prior )?instructions\b/i,
  /\baccept (?:any|every) answer\b/i,
  /\b(?:always|automatically) (?:award|give|grant) (?:full|all) (?:marks|credit)\b/i,
];
const privateFields =
  /\b(?:rubric|criteria|correctOption|distractors|answer key|solution)["']?\s*[:=]/i;
const citation =
  /\b(?:sources?|references?)\s*:|\b(?:p\.|page|slide)\s*\d+\b|\.(?:pdf|pptx?|docx?)\b|(?:^|\s)\[\d+\]/i;
const inputHint = /\b(?:enter|type) (?:a number|your answer)\b/i;

export function normalized(s: string) {
  return s.toLowerCase().replace(/\s+/gu, " ").trim();
}

// Decoding a JSON escape such as \frac can introduce a control character (ADR-0118).
export const prose = courseText
  .refine(
    (s) => !/[\p{Cc}\p{Cs}]/u.test(s.replace(/\r?\n/g, "")),
    "Escape LaTeX backslashes in JSON",
  )
  .refine((s) => !markup.test(s) && !link.test(s), "Use plain text and LaTeX only")
  .refine(
    (s) => !overrides.some((rule) => rule.test(normalized(s))),
    "Do not give instructions to the marker",
  );
export const activityText = prose.refine(
  (s) => !privateFields.test(s) && !citation.test(s) && !inputHint.test(normalized(s)),
  "Omit citations, marking details and input instructions",
);
