// Emit a self-checking page for an offline browser. See ../README.md.
import { readFileSync } from "node:fs";
import { stdout } from "node:process";
import { URL } from "node:url";
import { renderMaths } from "@synapse/ui/maths";
import { inlineTokenCss } from "../src/inline.ts";

const css = readFileSync(new URL(import.meta.resolve("@synapse/ui/maths.css")), "utf8");
const displays = [
  String.raw`\frac{1}{2}`,
  String.raw`\sum_{i=1}^n i`,
  String.raw`\int_a^b \exponentialE^{\imaginaryI x}\differentialD x`,
  String.raw`\begin{aligned}x^2+2x+1&=(x+1)^2\\x&=1\end{aligned}`,
];
const unsupported = [
  String.raw`\mathbb{R}`,
  String.raw`\mathbf{x}`,
  String.raw`\cancel{x}`,
  String.raw`\boxed{1}`,
  String.raw`\begin{array}{c|c}a&b\end{array}`,
  String.raw`\rule{2em}{1pt}`,
];

function checkLayout(sources) {
  const { document } = globalThis;
  const result = document.querySelector("output");
  const bounds = (node) => node.getBoundingClientRect();
  function check(ok, description) {
    if (!ok) {
      result.textContent = "FAIL: " + description;
      throw new Error(description);
    }
  }

  for (const block of document.querySelectorAll("section .synapse-maths")) {
    check(block.querySelector("math"), "Expected typeset display");
    check(block.scrollHeight === block.clientHeight, "Unexpected vertical scrolling");
  }
  const ink = globalThis.getComputedStyle(document.body).color;
  for (const content of document.querySelectorAll("math, [mathcolor], code")) {
    check(globalThis.getComputedStyle(content).color === ink, "Maths should use the page ink");
  }
  const [top, bottom] = document.querySelectorAll("mfrac > mn");
  check(bounds(top).bottom < bounds(bottom).top, "Fraction should stack");
  const rows = Array.from(document.querySelectorAll("mtr"));
  for (const [selector, edge] of [
    ["mtd:first-child mstyle", "right"],
    ["mtd:last-child mo", "left"],
  ]) {
    const [first, second] = rows.map((row) => bounds(row.querySelector(selector))[edge]);
    check(Math.round(first) === Math.round(second), "Misaligned " + edge + " edges");
  }
  const wide = document.querySelector("aside div");
  check(wide.scrollWidth > wide.clientWidth, "Long display should scroll locally");
  check(bounds(wide.querySelector("mi")).left >= bounds(wide).left, "First term clipped");

  const fallbacks = document.querySelectorAll("code");
  for (const [index, source] of sources.entries()) {
    const code = fallbacks[index];
    check(code?.textContent === source && bounds(code).height > 0, "Missing literal " + source);
  }
  result.textContent = "PASS";
}

stdout.write(`<!doctype html><meta charset="utf-8"><title>Maths rendering</title>
<style>${inlineTokenCss()}</style>
<style>
${css}
body { color: var(--ink); background: var(--paper) var(--grain); }
aside { width: 10em; }
</style>
<output>Pending</output>
<p>${renderMaths(String.raw`\color{red}{x}`, "inline")}</p>
<section>${displays.map((source) => renderMaths(source, "display")).join("")}</section>
<aside>${renderMaths("x+".repeat(20) + "1", "display")}</aside>
${unsupported.map((source) => renderMaths(source, "display")).join("")}
<script>(${checkLayout})(${JSON.stringify(unsupported)})</script>`);
