// Check the displayed text, even inside prose, code fences and incomplete JSON.
// Normalize escapes only for matching. Never rewrite the learner's question.
export function containsMarkingField(text: string): boolean {
  // JSON escapes use four hex digits per code unit (RFC 8259 §7).
  const visible = text
    .replace(/\\[nrt]/g, " ")
    .replace(/\\u([\da-fA-F]{4})/g, (_, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    )
    .replaceAll("\\", "");
  return (
    /["'](?:rubric|correctOption|expectedLatex|misconceptions|numerical)["']\s*:/.test(visible) ||
    (visible.includes("{") &&
      /[{,]\s*(?:rubric|correctOption|expectedLatex|misconceptions|numerical)\s*:/.test(visible))
  );
}
