// Model prompts kept as versioned text files in packages/core/prompts (#157).
// Each file is named <name>.v<version>.txt. Changing a prompt's wording means
// adding the next version's file and pointing the caller at it, so a reply can
// always be traced to the exact text that produced it.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

export const PROMPTS_DIR = fileURLToPath(new URL("../../prompts/", import.meta.url));

/** A prompt's text and the name and version it was loaded as. */
export interface Prompt {
  readonly name: string;
  readonly version: number;
  readonly text: string;
}

/**
 * Which prompt file produced a piece of content: `<name>.v<version>.txt`.
 * Stored with each generated question and lesson (#595).
 */
export const PromptRef = z.strictObject({
  name: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  version: z.number().int().positive(),
});
export type PromptRef = z.infer<typeof PromptRef>;

/** The prompts behind one piece of content, distinct, in the order they were used. */
export const PromptRefs = PromptRef.array()
  .min(1)
  .refine(
    (refs) => new Set(refs.map(({ name, version }) => `${name}.v${version}`)).size === refs.length,
    "Expected distinct prompt references",
  );
export type PromptRefs = z.infer<typeof PromptRefs>;

/** The name and version of a loaded prompt, without its text. */
export function promptRef({ name, version }: Prompt): PromptRef {
  return { name, version };
}

/**
 * Reads `<name>.v<version>.txt` from the prompts folder. The file's final
 * newline is not part of the prompt; Windows line endings become LF.
 */
export function loadPrompt(name: string, version: number, dir: string = PROMPTS_DIR): Prompt {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name))
    throw new Error(`Invalid prompt name ${JSON.stringify(name)}`);
  if (!Number.isInteger(version) || version < 1)
    throw new Error(`Invalid prompt version ${version}`);
  const raw = readFileSync(join(dir, `${name}.v${version}.txt`), "utf8");
  const text = raw.replace(/\r\n/g, "\n").replace(/\n$/, "");
  if (text.trim() === "") throw new Error(`Prompt ${name} v${version} is empty`);
  return { name, version, text };
}
