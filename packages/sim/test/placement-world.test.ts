import { loadTunables } from "@vanilla/core";
import { describe, expect, it } from "vitest";
import { placementWorld } from "../src/placement-world.js";

const tunables = await loadTunables();
const { high } = tunables.get<{ high: number }>("C6");
const size = 2 * high;

describe("placement comparison course", () => {
  it("replays the course and learner, shuffling only the tutor's tie order", () => {
    const run = (seed: number) => placementWorld(tunables, seed, "matched", size);
    const { student, map } = run(307);
    const replay = run(307);
    expect(replay.map).toEqual(map);
    expect(replay.student.theta).toEqual(student.theta);
    const order = map.map((item) => item.id);
    expect(order).not.toEqual([...student.items.keys()]);
    expect(run(308).map.map((item) => item.id)).not.toEqual(order);
    expect(new Set(map.map((item) => item.difficulty)).size).toBe(size);
    for (const item of map) {
      expect(student.difficulty.get(item.id)).toBe(item.difficulty);
      expect(student.items.get(item.id)).toEqual(item);
    }
  });

  it("gives each of three topics two disjoint four-leaf groups with equal marks", () => {
    const { map } = placementWorld(tunables, 307, "matched", size);
    expect(map).toHaveLength(size);
    expect(map.every((item) => item.marks === 1)).toBe(true);
    for (const topic of ["1", "2", "3"]) {
      for (const group of ["1", "2"]) {
        const members = map.filter((item) => item.id.startsWith(`${topic}.${group}.`));
        expect(members).toHaveLength(5);
        const advanced = members.find((item) => item.id.endsWith(".5"))!;
        const leaves = members.filter((item) => item !== advanced);
        expect(advanced.dependents).toEqual([]);
        expect(advanced.prerequisites.map((p) => p.itemId).sort()).toEqual(
          leaves.map((item) => item.id).sort(),
        );
        for (const leaf of leaves) {
          expect(leaf.prerequisites).toEqual([]);
          expect(leaf.dependents).toEqual([advanced.id]);
        }
      }
    }
    expect(() => placementWorld(tunables, 307, "matched", size - 1)).toThrow(RangeError);
  });

  it("varies only the hidden links, keeping the learner and visible course paired", () => {
    const matched = placementWorld(tunables, 307, "matched", size);
    const wrong = placementWorld(tunables, 307, "wrong-prerequisites", size);
    expect(wrong.map).toEqual(matched.map);
    expect(wrong.student.theta).toEqual(matched.student.theta);
    expect(wrong.student.difficulty).toEqual(matched.student.difficulty);
    expect(wrong.student.memories).toEqual(matched.student.memories);
    expect(wrong.student.taught).toEqual(matched.student.taught);
    expect(wrong.student.params).toEqual(matched.student.params);
    for (const item of matched.map.filter((i) => i.prerequisites.length)) {
      const hidden = wrong.student.items.get(item.id)!.prerequisites.map((p) => p.itemId);
      // Added links can restore a dropped edge. Strong links always remain.
      expect(hidden.length).toBeLessThan(item.prerequisites.length);
      for (const { itemId } of item.prerequisites) {
        if (itemId.endsWith(".2") || itemId.endsWith(".4")) expect(hidden).toContain(itemId);
      }
    }
  });
});
