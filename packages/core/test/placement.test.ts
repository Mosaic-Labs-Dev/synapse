import { describe, expect, it } from "vitest";
import {
  loadTunables,
  nextPlacementItem,
  placementLength,
  recordPlacementAnswer,
  startPlacement,
  type CourseMap,
  type PlacementState,
  type QuestionParams,
  type Tunables,
} from "../src/index.js";

const tunables: Tunables = await loadTunables();
const question: QuestionParams = { difficulty: 0, discrimination: 1, guessing: 0 };

function courseMap(ids: string[], links: [from: string, to: string][]) {
  return {
    items: ids.map((id) => ({ id, label: id })),
    edges: links.map(([from, to]) => ({ from, to, confidence: 1, source: "inferred" as const })),
  } satisfies Pick<CourseMap, "items" | "edges">;
}

// counting needs nothing; adding needs counting; multiplying needs adding.
const chain = courseMap(
  ["counting", "adding", "multiplying", "shapes"],
  [
    ["counting", "adding"],
    ["adding", "multiplying"],
  ],
);

function answer(map: typeof chain, state: PlacementState, score: number) {
  const next = nextPlacementItem(map, state, tunables);
  if (!next) throw new Error("expected another placement question");
  return recordPlacementAnswer(state, next, question, score);
}

describe("placement picks", () => {
  it("starts at the top of a prerequisite chain", () => {
    expect(nextPlacementItem(chain, startPlacement(chain, tunables), tunables)).toBe("multiplying");
  });

  it("checks the prerequisite next after a missed answer", () => {
    const state = answer(chain, startPlacement(chain, tunables), 0);
    expect(nextPlacementItem(chain, state, tunables)).toBe("adding");
  });

  it("moves away from a passed item before checking what it needs", () => {
    let state = answer(chain, startPlacement(chain, tunables), 1);
    expect(nextPlacementItem(chain, state, tunables)).toBe("shapes");
    state = answer(chain, state, 1);
    // Prerequisites of a passed item are still asked directly (ADR-0038).
    expect(nextPlacementItem(chain, state, tunables)).toBe("adding");
  });

  it("descends the chain while answers are missed", () => {
    let state = startPlacement(chain, tunables);
    const asked: string[] = [];
    for (let i = 0; i < 3; i++) {
      asked.push(nextPlacementItem(chain, state, tunables)!);
      state = answer(chain, state, 0);
    }
    expect(asked).toEqual(["multiplying", "adding", "counting"]);
  });

  it("prefers the most uncertain item before any link", () => {
    const state = startPlacement(chain, tunables);
    const abilities = new Map(state.abilities);
    abilities.set("shapes", { mean: 0, uncertainty: tunables.number("B1") * 2 });
    expect(nextPlacementItem(chain, { ...state, abilities }, tunables)).toBe("shapes");
  });

  it("prefers the item with more direct prerequisites", () => {
    const map = courseMap(
      ["a", "b", "c", "d", "e"],
      [
        ["a", "b"],
        ["c", "e"],
        ["d", "e"],
      ],
    );
    expect(nextPlacementItem(map, startPlacement(map, tunables), tunables)).toBe("e");
  });

  it("handles a cycle in the links", () => {
    const map = courseMap(
      ["a", "b"],
      [
        ["a", "b"],
        ["b", "a"],
      ],
    );
    expect(nextPlacementItem(map, startPlacement(map, tunables), tunables)).toBe("a");
  });
});

describe("placement updates", () => {
  it("leaves untested neighbours unchanged", () => {
    const start = startPlacement(chain, tunables);
    const state = recordPlacementAnswer(start, "multiplying", question, 1);
    expect(state.abilities.get("multiplying")!.uncertainty).toBeLessThan(tunables.number("B1"));
    for (const id of ["adding", "counting", "shapes"]) {
      expect(state.abilities.get(id)).toEqual(start.abilities.get(id));
    }
    // The earlier state is not changed.
    expect(start.abilities.get("multiplying")!.uncertainty).toBe(tunables.number("B1"));
  });

  it("rejects an item outside the map", () => {
    expect(() =>
      recordPlacementAnswer(startPlacement(chain, tunables), "missing", question, 1),
    ).toThrow(/not in the placement map/);
  });
});

describe("placement stopping", () => {
  it("stops at the lower end of C6", () => {
    const length = placementLength(tunables);
    expect(length).toBe(tunables.get<{ low: number }>("C6").low);
    const ids = Array.from({ length: length + 2 }, (_, i) => `item-${i}`);
    const map = courseMap(ids, []);
    let state = startPlacement(map, tunables);
    for (let i = 0; i < length; i++) {
      expect(nextPlacementItem(map, state, tunables)).not.toBeNull();
      state = answer(map, state, i % 2);
    }
    expect(state.answers).toHaveLength(length);
    expect(nextPlacementItem(map, state, tunables)).toBeNull();
  });

  it("stops when a small map is exhausted", () => {
    let state = startPlacement(chain, tunables);
    const asked = new Set<string>();
    for (let i = 0; i < chain.items.length; i++) {
      asked.add(nextPlacementItem(chain, state, tunables)!);
      state = answer(chain, state, 1);
    }
    expect(asked.size).toBe(chain.items.length);
    expect(nextPlacementItem(chain, state, tunables)).toBeNull();
  });
});
