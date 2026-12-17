import { PassThrough, Readable } from "node:stream";
import { AccessKeys, openDatabase, TutorLog } from "@synapse/core";
import { describe, expect, it } from "vitest";
import {
  addKeyCommand,
  parseRevokeArgs,
  readKeyFrom,
  revokeKeyCommand,
} from "../src/key-commands.js";

// Every test uses an in-memory store, never the data directory on this machine.
function store() {
  const db = openDatabase(":memory:");
  return { db, keys: new AccessKeys(db), log: new TutorLog(db) };
}

const never = () => Promise.reject(new Error("the key should not be read"));

describe("mcp:revoke-key", () => {
  it("revokes the key read from input and keeps the student's records", async () => {
    const { db, keys, log } = store();
    const { key, learnerId } = keys.issue();
    const other = keys.issue(learnerId);
    log.addNote(learnerId, "Private note");
    const result = await revokeKeyCommand(db, ["--key"], async () => `${key}\n`);
    expect(result.ok).toBe(true);
    expect(result.lines.join("\n")).not.toContain(key);
    expect(keys.learnerFor(key)).toBeUndefined();
    expect(keys.learnerFor(other.key)).toBe(learnerId);
    expect(log.notes(learnerId).map((n) => n.note)).toEqual(["Private note"]);
  });

  it("reports an unknown or already revoked key as a failure", async () => {
    const { db, keys } = store();
    const { key } = keys.issue();
    expect((await revokeKeyCommand(db, ["--key"], async () => "not-a-key")).ok).toBe(false);
    expect((await revokeKeyCommand(db, ["--key"], async () => key)).ok).toBe(true);
    expect((await revokeKeyCommand(db, ["--key"], async () => key)).ok).toBe(false);
    expect((await revokeKeyCommand(db, ["--key"], async () => "  ")).ok).toBe(false);
  });

  it("never takes the key from the command line", async () => {
    const { db, keys } = store();
    const { key } = keys.issue();
    for (const args of [["--key", key], [`--key=${key}`], [key], []]) {
      const result = await revokeKeyCommand(db, args, never);
      expect(result.ok).toBe(false);
      expect(result.lines.join("\n")).toMatch(/Usage/);
    }
    expect(parseRevokeArgs([`--key=${key}`])).toMatch(/takes no value/);
    expect(keys.learnerFor(key)).toBeDefined();
  });

  it("revokes every live key of one student by ID and leaves the others", async () => {
    const { db, keys, log } = store();
    const first = keys.issue();
    const second = keys.issue(first.learnerId);
    const someoneElse = keys.issue();
    log.addNote(first.learnerId, "Kept");
    const result = await revokeKeyCommand(db, ["--student", first.learnerId], never);
    expect(result).toEqual({ ok: true, lines: [expect.stringContaining("Revoked 2 key(s)")] });
    expect(keys.learnerFor(first.key)).toBeUndefined();
    expect(keys.learnerFor(second.key)).toBeUndefined();
    expect(keys.learnerFor(someoneElse.key)).toBe(someoneElse.learnerId);
    expect(log.notes(first.learnerId).map((n) => n.note)).toEqual(["Kept"]);
    // Still a key holder, so never the local stdio student, and can get a new key.
    expect(log.localLearner()).not.toBe(first.learnerId);
    expect((await revokeKeyCommand(db, ["--student", first.learnerId], never)).ok).toBe(false);
    expect(addKeyCommand(db, ["--student", first.learnerId]).ok).toBe(true);
  });

  it("fails for a student with no keys", async () => {
    const { db, log } = store();
    const local = log.localLearner();
    expect((await revokeKeyCommand(db, ["--student", local], never)).ok).toBe(false);
    expect((await revokeKeyCommand(db, ["--student"], never)).ok).toBe(false);
  });
});

describe("mcp:add-key", () => {
  it("issues another working key for a self-hosted student and prints it once", () => {
    const { db, keys } = store();
    const { key, learnerId } = keys.issue();
    const result = addKeyCommand(db, ["--student", learnerId]);
    expect(result.ok).toBe(true);
    expect(result.lines[0]).toBe(`Student ${learnerId}`);
    const printed = result.lines[1]?.replace("Access key (shown once): ", "") ?? "";
    expect(printed).not.toBe(key);
    expect(keys.learnerFor(printed)).toBe(learnerId);
    expect(keys.learnerFor(key)).toBe(learnerId);
    expect(JSON.stringify(db.prepare("SELECT * FROM access_keys").all())).not.toContain(printed);
  });

  it("refuses the local stdio student and unknown IDs", () => {
    const { db, log } = store();
    const local = log.localLearner();
    for (const args of [
      ["--student", local],
      ["--student", "no-such-student"],
    ]) {
      const result = addKeyCommand(db, args);
      expect(result.ok).toBe(false);
      expect(result.lines.join("\n")).not.toMatch(/shown once/);
    }
    expect(addKeyCommand(db, []).lines[0]).toMatch(/Usage/);
    expect(db.prepare("SELECT count(*) AS n FROM access_keys").get()).toEqual({ n: 0 });
    expect(log.localLearner()).toBe(local);
  });
});

describe("readKeyFrom", () => {
  it("reads the first line of piped input", async () => {
    const out = new PassThrough();
    expect(await readKeyFrom(Readable.from(["abc123\nignored\n"]), out)).toBe("abc123");
    expect(await readKeyFrom(Readable.from([]), out)).toBe("");
  });

  it("prompts on a terminal without echoing the key", async () => {
    const input = Object.assign(new PassThrough(), { isTTY: true });
    let shown = "";
    const output = new PassThrough();
    output.on("data", (chunk) => (shown += String(chunk)));
    const read = readKeyFrom(input, output);
    input.write("secret-key\r");
    expect(await read).toBe("secret-key");
    expect(shown).toContain("Access key to revoke:");
    expect(shown).not.toContain("secret-key");
  });
});
