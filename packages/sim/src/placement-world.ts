// Synthetic course for #307. The two maps differ only in the hidden prerequisites.
import {
  focusSettingsFromTunables,
  settingsFromTunables,
  type CourseItem,
  type Tunables,
} from "@synapse/core";
import { courseItems, type ParsedItem, type ParsedLink } from "./course.js";
import { mixSeed, normal, seeded } from "./random.js";
import { makeStudent, type TrueStudent } from "./students.js";

export function placementWorld(
  tunables: Tunables,
  seed: number,
  model: "matched" | "wrong-prerequisites",
  size: number,
): { student: TrueStudent; map: CourseItem[] } {
  // As in #286, use three topics, equal marks and known standard-normal difficulties.
  // At twice the upper C6 endpoint this gives two groups of five per topic.
  const topics = 3;
  const { low, high } = tunables.get<{ low: number; high: number }>("C6");
  const groupSize = high - low;
  const groupsPerTopic = size / (topics * groupSize);
  if (
    !Number.isInteger(groupsPerTopic) ||
    groupsPerTopic < 1 ||
    groupSize <= 1 ||
    groupSize % 2 !== 1
  ) {
    throw new RangeError("Expected complete groups with an even number of prerequisites");
  }

  const drawDifficulty = seeded(mixSeed(seed, 0));
  const items: ParsedItem[] = [];
  const links: ParsedLink[] = [];
  const difficulty = new Map<string, number>();
  const marks = new Map<string, number>();
  for (let topic = 1; topic <= topics; topic++) {
    for (let group = 1; group <= groupsPerTopic; group++) {
      const prefix = `${topic}.${group}.`;
      for (let position = 1; position <= groupSize; position++) {
        const id = prefix + position;
        items.push({ id, topic: String(topic), label: id });
        difficulty.set(id, normal(drawDifficulty));
        marks.set(id, 1);
        if (position === groupSize) continue;
        // Split the leaves at the wrong-prerequisites cutoff in students.ts.
        links.push({
          from: id,
          to: prefix + groupSize,
          confidence: position % 2 === 0 ? 1 : 0.65,
          ambiguous: false,
        });
      }
    }
  }

  const map = courseItems(items, links, marks, difficulty);
  const draw = (variant: typeof model) =>
    makeStudent({
      model: variant,
      mapItems: map,
      links,
      difficulty,
      defaults: settingsFromTunables(tunables),
      focusDefaults: focusSettingsFromTunables(tunables),
      start: new Date("2027-05-12"), // Same simulation clock as #286.
      random: seeded(mixSeed(seed, 1)),
      world: "evidence",
    });
  // The usual stress model also shifts root abilities and changes the order of
  // random draws. Take just its graph to keep ability and memory paired.
  const matched = draw("matched");
  const student = model === "matched" ? matched : { ...matched, model, items: draw(model).items };

  // The hidden graph uses earlier items in topic order. Shuffle only the tutor's
  // tie order after building that graph, with a stream independent of both draws.
  const order = seeded(mixSeed(seed, 2));
  for (let i = map.length - 1; i > 0; i--) {
    const j = Math.floor(order() * (i + 1));
    [map[i], map[j]] = [map[j]!, map[i]!];
  }
  return { student, map };
}
