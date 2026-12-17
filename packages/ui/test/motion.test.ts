import { describe, expect, it } from "vitest";
import { inlineTokenCss } from "@synapse/ui/inline";

const css = inlineTokenCss().replace(/\s+/g, " ");
// Match the preference block and its flat rules, leaving the fallback intact.
const permitted = /@media \(prefers-reduced-motion: no-preference\) \{((?:[^{}]|\{[^{}]*\})*)\}/;

describe("shared motion helpers", () => {
  it("stays static for reduced and unsupported preferences", () => {
    const fallback = css.replace(permitted, "");
    expect(fallback).toMatch(
      /\.synapse-motion-ink, \.synapse-motion-rule \{ [^{}]*transition-property: none; \}/,
    );
    expect(fallback.replace("transition-property: none;", "")).not.toMatch(
      /(?:transition|animation)[\w-]*:|@keyframes/,
    );
  });

  it("opts into ink and border colour separately or together, with a shared duration", () => {
    const rules = css.match(permitted)?.[1];
    expect(rules).toMatch(
      /\.synapse-motion-ink, \.synapse-motion-rule \{ transition-duration: 70ms; \}/,
    );
    expect(rules).toContain(".synapse-motion-ink { transition-property: color; }");
    expect(rules).toContain(".synapse-motion-rule { transition-property: border-color; }");
    expect(rules).toContain(
      ".synapse-motion-ink.synapse-motion-rule { transition-property: color, border-color; }",
    );
    expect(rules).not.toMatch(/transition-delay|transition:|animation|@keyframes/);
  });
});
