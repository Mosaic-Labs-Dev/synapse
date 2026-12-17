import { spawnSync } from "node:child_process";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  consoleSelectionLog,
  DEFAULT_OPTIONS,
  loadTunables,
  pickNext,
  scoreCandidates,
  settingsFromTunables,
} from "../src/index.js";
import type { CourseItem, PickContext, SelectionLogEntry } from "../src/index.js";

const NOW = new Date(Date.UTC(2026, 11, 1, 9));

function item(id: string, marks = 1): CourseItem {
  return { id, marks, difficulty: 0, prerequisites: [], dependents: [] };
}

async function ctx(extra: Partial<PickContext> = {}): Promise<PickContext> {
  const items = [item("a"), item("b", 3), item("c", 2)];
  return {
    now: NOW,
    examDate: new Date(NOW.getTime() + 21 * 24 * 60 * 60 * 1000),
    items: new Map(items.map((i) => [i.id, i])),
    beliefs: new Map([
      ["a", { ability: { mean: 0, uncertainty: 0.5 }, taught: true }],
      ["b", { ability: { mean: 0, uncertainty: 0.5 }, taught: true }],
      ["c", { ability: { mean: 0, uncertainty: 1.5 }, taught: false }],
    ]),
    speedFactor: 1,
    focus: { gain: 1, accuracy: 1 },
    settings: settingsFromTunables(await loadTunables()),
    options: { ...DEFAULT_OPTIONS, sampling: "mean" },
    random: Math.random,
    ...extra,
  };
}

afterEach(() => vi.restoreAllMocks());

describe("selection log (#174)", () => {
  it("records every candidate best first, and the logged winner is the pick", async () => {
    const entries: SelectionLogEntry[] = [];
    const c = await ctx({ log: (entry) => entries.push(entry) });
    const picked = pickNext(c);
    expect(entries).toHaveLength(1);
    const [entry] = entries;
    expect(entry!.picked).toEqual(picked);
    expect(entry!.candidates[0]).toEqual(picked);
    expect(entry!.at).toBe(NOW.toISOString());
    expect(entry!.candidates).toEqual(scoreCandidates(await ctx()));
    for (let i = 1; i < entry!.candidates.length; i++) {
      expect(entry!.candidates[i - 1]!.score).toBeGreaterThanOrEqual(entry!.candidates[i]!.score);
    }
    for (const candidate of entry!.candidates) {
      expect(Object.keys(candidate)).toEqual(
        expect.arrayContaining(["marksGained", "minutes", "score", "chanceRightNow"]),
      );
    }
  });

  it("logs an empty pick too", async () => {
    const entries: SelectionLogEntry[] = [];
    const c = await ctx({ items: new Map(), beliefs: new Map(), log: (e) => entries.push(e) });
    expect(pickNext(c)).toBeUndefined();
    expect(entries).toEqual([{ at: NOW.toISOString(), picked: undefined, candidates: [] }]);
  });

  it("writes nothing when the log is off", async () => {
    const spies = (["log", "debug", "info", "warn", "error"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => {}),
    );
    pickNext(await ctx());
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  it("writes one JSON line per pick with the console log", async () => {
    const diagnostic = vi.spyOn(console, "error").mockImplementation(() => {});
    const picked = pickNext(await ctx({ log: consoleSelectionLog }));
    expect(diagnostic).toHaveBeenCalledTimes(1);
    const line = JSON.parse(diagnostic.mock.calls[0]![0] as string) as {
      selection: SelectionLogEntry;
    };
    expect(line.selection.picked).toEqual(picked);
  });

  it("keeps selection diagnostics off the Node stdio protocol stream", () => {
    // Vitest intercepts console calls. Capture the actual pipes of a fresh Node process.
    const source = new URL("../src/selector/score.ts", import.meta.url).href;
    const entry = { at: NOW.toISOString(), candidates: [] };
    const child = spawnSync(
      process.execPath,
      [
        "--import",
        "tsx",
        "--input-type=module",
        "--eval",
        `import { consoleSelectionLog } from ${JSON.stringify(source)};
       consoleSelectionLog(${JSON.stringify(entry)});`,
      ],
      { encoding: "utf8" },
    );
    expect(child.status, child.stderr).toBe(0);
    expect(child.stdout).toBe("");
    expect(child.stderr).toBe(JSON.stringify({ selection: entry }) + "\n");
  });
});
