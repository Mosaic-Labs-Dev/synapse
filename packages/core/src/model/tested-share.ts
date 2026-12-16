// The share of items tested (ADR-0040): how much of the course has evidence
// behind it. A plain count of items, overall and per topic.

export type TestedCount = {
  tested: number;
  total: number;
  /** tested / total, or null when the group has no items. */
  share: number | null;
};

export type TestedShare = {
  overall: TestedCount;
  /** One group per topic in first-seen order; items with no topic are under `null`. */
  topics: ({ topicId: string | null } & TestedCount)[];
};

/**
 * Count the course items that have been tested. `tested` holds the IDs of
 * items a marked attempt has asked about (ADR-0038), such as
 * `AttemptStore.testedItemIds`. IDs that are not in `items` are ignored, so a
 * lesson, a starting guess or a stale ID never adds to the count.
 */
export function testedShare(
  items: readonly { id: string; topicId?: string | undefined }[],
  tested: Iterable<string>,
): TestedShare {
  const done = new Set(tested);
  const groups = new Map<string | null, { tested: number; total: number }>();
  let count = 0;
  for (const item of items) {
    const key = item.topicId ?? null;
    const group = groups.get(key) ?? { tested: 0, total: 0 };
    group.total++;
    if (done.has(item.id)) {
      group.tested++;
      count++;
    }
    groups.set(key, group);
  }
  return {
    overall: withShare({ tested: count, total: items.length }),
    topics: Array.from(groups, ([topicId, group]) => ({ topicId, ...withShare(group) })),
  };
}

function withShare({ tested, total }: { tested: number; total: number }): TestedCount {
  return { tested, total, share: total ? tested / total : null };
}
