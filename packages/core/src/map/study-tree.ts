import type { CourseMap, Edge, Item } from "./types.js";

export interface StudyGroup {
  label: string;
  total: number;
  tested: number;
  /** Mean of the latest score for each tested item, with no imputed grades. */
  meanScore: number | null;
}

export interface StudyLeaf {
  path: string[];
  ancestors: StudyGroup[];
  attempts: number;
  lastScore: number | null;
  prerequisites: Edge[];
  learnTogether: string[];
}

interface Branch {
  progress: StudyGroup;
  sum: number;
  children: Map<string, Branch>;
}

function groups(item: Item): string[] {
  if (item.topicPath) return [...item.topicPath];
  // Maps saved before nested extraction still carry a topic and/or subtopic.
  return [...new Set([item.topicId, item.subtopic].filter((s): s is string => !!s))];
}

/**
 * A view of the current course for selection. Pass graded attempts in time
 * order. No events are written and the learner's ability priors stay intact.
 * Prerequisites are separate from ancestry, including either-or links.
 */
export function studyTree(
  map: CourseMap,
  history: readonly { itemId: string; score: number }[],
): Map<string, StudyLeaf> {
  const leaves = new Map<string, StudyLeaf>();
  for (const item of map.items) {
    leaves.set(item.id, {
      path: groups(item),
      ancestors: [],
      attempts: 0,
      lastScore: null,
      prerequisites: [],
      learnTogether: [],
    });
  }
  for (const { itemId, score } of history) {
    const leaf = leaves.get(itemId);
    if (!leaf || !Number.isFinite(score)) continue;
    leaf.attempts++;
    leaf.lastScore = score;
  }
  for (const edge of map.edges) {
    if (leaves.has(edge.from)) leaves.get(edge.to)?.prerequisites.push({ ...edge });
  }
  for (const { itemIds } of map.learnTogether) {
    const ids = new Set(itemIds.filter((id) => leaves.has(id)));
    for (const id of ids) {
      const leaf = leaves.get(id)!;
      leaf.learnTogether = [...new Set([...leaf.learnTogether, ...ids])].filter((v) => v !== id);
    }
  }

  // A name can recur in different branches or in distinct syllabus topics
  // with identical titles. Index by topic ID first, then descend by name.
  const roots = new Map<string | undefined, Map<string, Branch>>();
  for (const { id, topicId } of map.items) {
    const leaf = leaves.get(id)!;
    let siblings = roots.get(topicId) ?? new Map<string, Branch>();
    roots.set(topicId, siblings);
    for (const label of leaf.path) {
      let branch = siblings.get(label);
      if (!branch) {
        branch = {
          progress: { label, total: 0, tested: 0, meanScore: null },
          sum: 0,
          children: new Map(),
        };
        siblings.set(label, branch);
      }
      const { progress } = branch;
      progress.total++;
      if (leaf.lastScore !== null) {
        branch.sum += leaf.lastScore;
        progress.tested++;
        progress.meanScore = branch.sum / progress.tested;
      }
      leaf.ancestors.push(progress);
      siblings = branch.children;
    }
  }
  return leaves;
}
