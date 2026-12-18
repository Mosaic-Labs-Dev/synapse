// Commands that manage access keys on a self-hosted server (ADR-0126, #615).
// The entry points (revoke-key.ts, add-key.ts) only open the database and
// wire up standard input and output; the logic lives here so it can be tested
// against an in-memory store.

import { Writable, type Readable } from "node:stream";
import { createInterface } from "node:readline/promises";
import type { DatabaseSync } from "node:sqlite";
import { AccessKeys } from "@vanilla/core";

/** What a command prints, and whether it succeeded. */
export interface CommandResult {
  ok: boolean;
  lines: string[];
}

type RevokeTarget = { kind: "key" } | { kind: "student"; learnerId: string };

/**
 * Reads `--key` or `--student <id>`. The key itself is never taken from the
 * command line, so it can't land in shell history or the process list.
 */
export function parseRevokeArgs(args: string[]): RevokeTarget | string {
  const usage =
    "Usage: npm run mcp:revoke-key -- --key   (then enter the key)\n" +
    "       npm run mcp:revoke-key -- --student <student-id>";
  if (args.length === 1 && args[0] === "--key") return { kind: "key" };
  if (args.length === 2 && args[0] === "--student" && args[1] && !args[1].startsWith("--")) {
    return { kind: "student", learnerId: args[1] };
  }
  if (args.some((arg) => arg.startsWith("--key"))) {
    return `--key takes no value: the key is read from standard input or a prompt.\n${usage}`;
  }
  return usage;
}

/** Reads `--student <id>` for the add-key command. */
export function parseAddKeyArgs(args: string[]): string | { learnerId: string } {
  if (args.length === 2 && args[0] === "--student" && args[1] && !args[1].startsWith("--")) {
    return { learnerId: args[1] };
  }
  return "Usage: npm run mcp:add-key -- --student <student-id>";
}

/** Revokes one key (read through `readKey`) or every live key of one student. */
export async function revokeKeyCommand(
  db: DatabaseSync,
  args: string[],
  readKey: () => Promise<string>,
): Promise<CommandResult> {
  const target = parseRevokeArgs(args);
  if (typeof target === "string") return { ok: false, lines: [target] };
  const keys = new AccessKeys(db);
  if (target.kind === "key") {
    const key = (await readKey()).trim();
    if (!key) return { ok: false, lines: ["No key given."] };
    return keys.revoke(key)
      ? { ok: true, lines: ["Key revoked. The student and their records are kept."] }
      : { ok: false, lines: ["No live key matches. Nothing was revoked."] };
  }
  const count = keys.revokeLearner(target.learnerId);
  return count > 0
    ? {
        ok: true,
        lines: [
          `Revoked ${count} key(s) for student ${target.learnerId}. ` +
            "The student and their records are kept.",
        ],
      }
    : { ok: false, lines: [`Student ${target.learnerId} holds no live key. Nothing was revoked.`] };
}

/**
 * Issues another key for a self-hosted student who already holds one, and
 * returns it once. The local stdio student, who never holds a key, is refused.
 */
export function addKeyCommand(db: DatabaseSync, args: string[]): CommandResult {
  const parsed = parseAddKeyArgs(args);
  if (typeof parsed === "string") return { ok: false, lines: [parsed] };
  try {
    const { learnerId, key } = new AccessKeys(db).issue(parsed.learnerId);
    return { ok: true, lines: [`Student ${learnerId}`, `Access key (shown once): ${key}`] };
  } catch {
    return {
      ok: false,
      lines: [
        `Student ${parsed.learnerId} is not a self-hosted student. ` +
          "Only a student who was issued a key can be given another; " +
          "the local stdio student never holds one. Use npm run mcp:add-student for a new student.",
      ],
    };
  }
}

/**
 * Reads a key from standard input. From a terminal it prompts and hides what
 * is typed; from a pipe it reads the first line.
 */
export async function readKeyFrom(
  input: Readable & { isTTY?: boolean },
  output: NodeJS.WritableStream,
): Promise<string> {
  const tty = input.isTTY === true;
  let muted = false;
  const sink = new Writable({
    write(chunk, _encoding, done) {
      if (!muted) output.write(chunk);
      done();
    },
  });
  const rl = createInterface({ input, output: tty ? sink : undefined, terminal: tty });
  try {
    if (tty) {
      const answer = rl.question("Access key to revoke: ");
      muted = true;
      const key = await answer;
      output.write("\n");
      return key;
    }
    for await (const line of rl) return line;
    return "";
  } finally {
    rl.close();
  }
}
