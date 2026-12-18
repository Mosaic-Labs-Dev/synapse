import { expect, it } from "vitest";
import {
  allMastered,
  isMastered,
  learnerBeliefs,
  loadTunables,
  pickPracticeItem,
  pickStretchPart,
  practiceCourse,
  stretchGateOpen,
  type ItemBelief,
  type PracticeTurn,
  type StretchPart,
} from "../src/index.js";

const now = new Date("2027-01-10T09:00:00Z");
const atMean = () => 0.75;
const items = [{ id: "area" }, { id: "volume" }];

async function tunablesWith(values: Record<string, number>) {
  const base = await loadTunables();
  return base.forStudent(
    Object.fromEntries(
      Object.entries(values).map(([id, value]) => [
        id,
        { manual: { value, setAt: now.toISOString() } },
      ]),
    ),
  );
}

function belief(mean: number, stability?: number): ItemBelief {
  return {
    ability: { mean, uncertainty: 0.5 },
    taught: true,
    ...(stability === undefined
      ? {}
      : {
          memory: {
            stability,
            difficulty: 5,
            lastReview: now.toISOString(),
            due: now.toISOString(),
          },
        }),
  };
}

const strong = belief(3, 30);
const weak = belief(-3, 1);
const part = (tier: StretchPart["tier"], prerequisites: string[] = []): StretchPart => ({
  fileName: "2024.pdf",
  partId: "q3b",
  tier,
  prerequisites,
});
const beliefs = (area: ItemBelief, volume: ItemBelief) =>
  new Map([
    ["area", area],
    ["volume", volume],
  ]);
const ALL_ON = { C109: 1, C111: 0.7, C112: 0.9, C113: 10 };

it("keeps every gate closed while its value is TBD", async () => {
  const base = await loadTunables();
  for (const id of ["C109", "C111", "C112", "C113"]) expect(base.sourceOf(id)).toBe("unset");
  const b = beliefs(strong, strong);
  expect(isMastered(strong, base)).toBe(false);
  expect(allMastered(items, b, base)).toBe(false);
  expect(stretchGateOpen(part("A", ["area"]), items, b, base)).toBe(false);
  expect(stretchGateOpen(part("B"), items, b, base)).toBe(false);
  // C109 on, but C111 and C112/C113 still TBD: nothing opens.
  const onlyFrequency = await tunablesWith({ C109: 1 });
  const parts = [part("A", ["area"]), part("B")];
  expect(
    pickStretchPart({ parts, items, beliefs: b, tunables: onlyFrequency, random: () => 0 }),
  ).toBeUndefined();
});

it("offers nothing when C109 is unset or 0", async () => {
  const b = beliefs(strong, strong);
  const parts = [part("A", ["area"])];
  const unset = await tunablesWith({ C111: 0.7, C112: 0.9, C113: 10 });
  expect(
    pickStretchPart({ parts, items, beliefs: b, tunables: unset, random: () => 0 }),
  ).toBeUndefined();
  const zero = await tunablesWith({ ...ALL_ON, C109: 0 });
  expect(
    pickStretchPart({ parts, items, beliefs: b, tunables: zero, random: () => 0 }),
  ).toBeUndefined();
});

it("offers Tier A only when every prerequisite is above the stretch bar", async () => {
  const tunables = await tunablesWith(ALL_ON);
  const a = part("A", ["area", "volume"]);
  expect(stretchGateOpen(a, items, beliefs(strong, strong), tunables)).toBe(true);
  expect(stretchGateOpen(a, items, beliefs(strong, weak), tunables)).toBe(false);
  // A prerequisite with no belief at all is not confident.
  expect(stretchGateOpen(part("A", ["ghost"]), items, beliefs(strong, strong), tunables)).toBe(
    false,
  );
});

it("does not need mastery for Tier A", async () => {
  const tunables = await tunablesWith(ALL_ON);
  // Confident but no stable memory: not mastered, yet Tier A opens.
  const confident = belief(3);
  const b = beliefs(confident, confident);
  expect(isMastered(confident, tunables)).toBe(false);
  expect(stretchGateOpen(part("A", ["area"]), items, b, tunables)).toBe(true);
});

it("offers Tier B only once all items are mastered and stable", async () => {
  const tunables = await tunablesWith(ALL_ON);
  expect(stretchGateOpen(part("B"), items, beliefs(strong, strong), tunables)).toBe(true);
  expect(stretchGateOpen(part("B"), items, beliefs(strong, weak), tunables)).toBe(false);
  // Confident but memory not yet stable enough.
  expect(stretchGateOpen(part("B"), items, beliefs(strong, belief(3, 2)), tunables)).toBe(false);
  expect(stretchGateOpen(part("B"), [], new Map(), tunables)).toBe(false);
});

it("never offers an unsourced part", async () => {
  const tunables = await tunablesWith(ALL_ON);
  const b = beliefs(strong, strong);
  expect(stretchGateOpen(part(undefined), items, b, tunables)).toBe(false);
  expect(
    pickStretchPart({ parts: [part(undefined)], items, beliefs: b, tunables, random: () => 0 }),
  ).toBeUndefined();
});

it("picks among open parts at the C109 chance", async () => {
  const tunables = await tunablesWith({ ...ALL_ON, C109: 0.25 });
  const open = part("A", ["area"]);
  const closed = part("A", ["volume"]);
  const b = beliefs(strong, weak);
  const draws = [0.1, 0.99];
  expect(
    pickStretchPart({
      parts: [closed, open],
      items,
      beliefs: b,
      tunables,
      random: () => draws.shift()!,
    }),
  ).toBe(open);
  expect(
    pickStretchPart({ parts: [open], items, beliefs: b, tunables, random: () => 0.5 }),
  ).toBeUndefined();
  expect(
    pickStretchPart({ parts: [], items, beliefs: b, tunables, random: () => 0 }),
  ).toBeUndefined();
});

it("leaves mastery out of selection and estimates", async () => {
  const base = await loadTunables();
  const on = await tunablesWith(ALL_ON);
  const turns: PracticeTurn[] = ["area", "volume"].map((itemId) => ({
    itemId,
    score: 1,
    question: { id: `q-${itemId}`, format: "free-text", difficulty: 0 },
    answeredAt: new Date(now.getTime() - 60_000),
  }));
  expect(learnerBeliefs(items, [], turns, on)).toEqual(learnerBeliefs(items, [], turns, base));
  // The mastery tunables do not change the pick, so mastered items are still served.
  const pick = (t: typeof base) =>
    pickPracticeItem({ items, edges: [], history: turns, tunables: t, now, random: atMean });
  expect(pick(on)).toEqual(pick(base));
  expect(pick(on)).toBeDefined();
  expect(practiceCourse(items, []).get("area")!.marks).toBe(0.5);
});
