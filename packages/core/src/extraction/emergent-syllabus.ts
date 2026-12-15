// Extraction step 1, fallback: when no syllabus is uploaded, build one from
// the bottom up (ADR-0050, decided by V on 2026-12-15).
//
// Items -> subtopics -> topics -> syllabus:
// 1. Build a graph of the items. Prerequisite links join items, weighted by
//    confidence, and items in the same subtopic of the same lecture are joined
//    too, so the extraction's own grouping counts.
// 2. Find communities with Louvain (graphology-communities-louvain). Each
//    community is an emergent topic. Graphify clusters its graphs the same way
//    with Leiden, a refinement of Louvain (https://github.com/Graphify-Labs/graphify).
// 3. Order topics by where their items appear in the course, in code.
// 4. The LLM only names and summarises each topic.
// The package is CommonJS, so under Node's ESM its default export arrives as
// the module object; type the function we use by hand.
type Louvain = (
  graph: UndirectedGraph,
  options: { getEdgeWeight: string; resolution: number; rng: () => number },
) => Record<string, number>;
const louvain = ((louvainModule as unknown as { default?: Louvain }).default ??
  louvainModule) as unknown as Louvain;

// The result is marked "inferred": weaker at spotting topics dropped from the
// exam, and for the student to confirm.

import { UndirectedGraph } from "graphology";
import louvainModule from "graphology-communities-louvain";
import { z } from "zod";
import { completeJson } from "../llm/json.js";
import type { LlmClient } from "../llm/llm.js";
import type { Edge, Item } from "../map/types.js";
import type { Tunables } from "../tunables/tunables.js";
import type { LectureItemSet } from "./links.js";
import type { Syllabus, SyllabusTopic } from "./syllabus.js";

export interface EmergentSyllabus {
  syllabus: Syllabus;
  /** Topic ID for every item. */
  itemTopics: Record<string, string>;
}

/** Groups items into emergent topics, in course order. Exported for testing. */
export function clusterItems(
  lectures: LectureItemSet[],
  edges: Edge[],
  resolution: number,
): { items: Item[]; lectures: string[] }[] {
  const graph = new UndirectedGraph();
  const position = new Map<string, number>();
  const lectureOf = new Map<string, string>();
  lectures.forEach((lecture, l) =>
    lecture.items.forEach((item, i) => {
      graph.mergeNode(item.id);
      position.set(item.id, l + i / Math.max(1, lecture.items.length));
      lectureOf.set(item.id, lecture.fileName);
    }),
  );

  const addWeight = (a: string, b: string, weight: number) => {
    if (a === b || !graph.hasNode(a) || !graph.hasNode(b)) return;
    const existing = graph.edge(a, b);
    if (existing) graph.updateEdgeAttribute(existing, "weight", (w: number) => w + weight);
    else graph.addEdge(a, b, { weight });
  };
  for (const edge of edges) addWeight(edge.from, edge.to, edge.confidence);
  // Chain the items of each subtopic within a lecture, weight 1.
  for (const lecture of lectures) {
    const bySubtopic = new Map<string, Item[]>();
    for (const item of lecture.items) {
      const key = item.subtopic ?? item.id;
      bySubtopic.set(key, [...(bySubtopic.get(key) ?? []), item]);
    }
    for (const group of bySubtopic.values()) {
      for (let i = 1; i < group.length; i++) addWeight(group[i - 1]!.id, group[i]!.id, 1);
    }
  }

  const communities = louvain(graph, {
    getEdgeWeight: "weight",
    resolution,
    rng: seededRandom(1),
  });

  const groups = new Map<number, Item[]>();
  const all = lectures.flatMap((l) => l.items);
  for (const item of all) {
    const c = communities[item.id]!;
    groups.set(c, [...(groups.get(c) ?? []), item]);
  }
  const meanPosition = (items: Item[]) =>
    items.reduce((sum, i) => sum + position.get(i.id)!, 0) / items.length;
  return [...groups.values()]
    .sort((a, b) => meanPosition(a) - meanPosition(b))
    .map((items) => ({
      items,
      lectures: [...new Set(items.map((i) => lectureOf.get(i.id)!))],
    }));
}

const Naming = z.object({
  courseTitle: z.string(),
  topics: z.array(
    z.object({
      index: z.number().int().nonnegative(),
      title: z.string().min(1),
      summary: z.string(),
    }),
  ),
});

const SYSTEM = `You name the topics of a course whose syllabus is missing. The topics were found by
grouping the course's testable items. For each numbered group, give a short topic title in the
course's own terms and a one-sentence summary of what it covers. Also give the course a title.
Do not merge, split or reorder groups.
Reply with only a JSON object:
{"courseTitle": string, "topics": [{"index": group number, "title": string, "summary": string}]}`;

/** Builds an inferred syllabus from extracted items and their links. */
export async function inferSyllabus(
  llm: LlmClient,
  lectures: LectureItemSet[],
  edges: Edge[],
  tunables: Tunables,
): Promise<EmergentSyllabus> {
  const groups = clusterItems(lectures, edges, tunables.number("C49"));
  const content = groups
    .map((g, index) => {
      const subtopics = [...new Set(g.items.map((i) => i.subtopic ?? i.label))];
      return `Group ${index} (${g.items.length} items; subtopics: ${subtopics.join("; ")})`;
    })
    .join("\n");
  const naming = await completeJson(
    llm,
    { system: SYSTEM, messages: [{ role: "user", content }], maxTokens: 16000 },
    Naming,
  );

  const usedIds = new Set<string>();
  const itemTopics: Record<string, string> = {};
  const topics: SyllabusTopic[] = groups.map((group, index) => {
    const named = naming.topics.find((t) => t.index === index);
    const title = named?.title ?? `Topic ${index + 1}`;
    const id = uniqueSlug(title, usedIds);
    for (const item of group.items) itemTopics[item.id] = id;
    return { id, title, summary: named?.summary ?? "", lectures: group.lectures };
  });

  return {
    syllabus: {
      courseTitle: naming.courseTitle,
      academicYear: null,
      examFormat: null,
      topics,
      source: "inferred",
      fileName: null,
    },
    itemTopics,
  };
}

function uniqueSlug(title: string, used: Set<string>): string {
  const base =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "topic";
  let id = base;
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
  used.add(id);
  return id;
}

/** A fixed-seed random number generator, so clustering is repeatable. */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}
