// The simulated course: items, prerequisite links and exam weights, read
// from the extraction's review files (ADR-0050). Course data is not kept in
// the repo; pass the files' paths to the CLI.

import type { CourseItem } from "@synapse/core";

export interface ParsedItem {
  id: string;
  label: string;
  topic: string;
}

export interface ParsedLink {
  from: string;
  to: string;
  confidence: number;
  ambiguous: boolean;
}

export interface Paper {
  name: string;
  year: number;
  /** Each tagged part: its share of the paper and its primary items. */
  parts: { share: number; primary: string[] }[];
}

export interface Course {
  items: ParsedItem[];
  links: ParsedLink[];
  papers: Paper[];
}

const ITEM_LINE = /^- \*\*\[(\d+\.\d+\.\d+)\] (.+?)\*\*/;
const TOPIC_LINE = /^## Topic (\d+):/;
const LINK_ROW = /^\| \[(\d+\.\d+\.\d+)\][^|]*\| \[(\d+\.\d+\.\d+)\][^|]*\| ([\d.]+) \| ([^|]*)\|/;

/** Reads items and links from the "course map for review" markdown. */
export function parseReviewMap(markdown: string): Pick<Course, "items" | "links"> {
  const items: ParsedItem[] = [];
  const links: ParsedLink[] = [];
  let topic = "";
  for (const line of markdown.split("\n")) {
    const t = TOPIC_LINE.exec(line);
    if (t) topic = t[1]!;
    const i = ITEM_LINE.exec(line);
    if (i) items.push({ id: i[1]!, label: i[2]!.trim(), topic });
    const l = LINK_ROW.exec(line);
    if (l) {
      links.push({
        from: l[1]!,
        to: l[2]!,
        confidence: Number(l[3]),
        ambiguous: l[4]!.trim() === "yes",
      });
    }
  }
  return { items, links };
}

const PAPER_HEADING = /^#{2,3} (\S+\.pdf) \((\d{4})\)/;

/**
 * Reads past-paper parts from the extraction report: each part's share of
 * the paper and its primary items, matched to items by label. Untagged parts
 * ("none: gap") are left out.
 */
export function parsePapers(markdown: string, items: readonly ParsedItem[]): Paper[] {
  const idByLabel = new Map(items.map((i) => [i.label, i.id]));
  const papers: Paper[] = [];
  let current: Paper | undefined;
  for (const line of markdown.split("\n")) {
    const h = PAPER_HEADING.exec(line);
    if (h) {
      current = { name: h[1]!, year: Number(h[2]), parts: [] };
      papers.push(current);
      continue;
    }
    if (line.startsWith("#")) current = undefined;
    if (!current || !line.startsWith("| Q")) continue;
    const cells = line.split("|").map((c) => c.trim());
    const share = Number(cells[2]!.replace("%", "")) / 100;
    const primary = cells[4]!
      .split(";")
      .map((label) => idByLabel.get(label.trim()))
      .filter((id): id is string => id !== undefined);
    if (primary.length > 0) current.parts.push({ share, primary });
  }
  return papers;
}

/** Each item's share of one paper: a part's share splits equally among its primary items. */
export function itemSharesOf(paper: Paper): Map<string, number> {
  const shares = new Map<string, number>();
  for (const { share, primary } of paper.parts) {
    for (const id of primary) shares.set(id, (shares.get(id) ?? 0) + share / primary.length);
  }
  return shares;
}

/**
 * Expected marks per item out of `totalMarks` (ADR-0059): a Dirichlet
 * update with an even prior over items worth `kappa` papers (B11), plus each
 * paper's item shares.
 */
export function dirichletMarks(
  itemIds: readonly string[],
  papers: readonly Paper[],
  kappa: number,
  totalMarks: number,
): Map<string, number> {
  const counts = new Map(itemIds.map((id) => [id, kappa / itemIds.length]));
  let total = kappa;
  for (const paper of papers) {
    for (const [id, share] of itemSharesOf(paper)) {
      counts.set(id, (counts.get(id) ?? 0) + share);
      total += share;
    }
  }
  return new Map([...counts].map(([id, c]) => [id, (c / total) * totalMarks]));
}

/** Marks per item on one real paper, for the held-out-paper backtest. */
export function paperMarks(paper: Paper, totalMarks: number): Map<string, number> {
  const shares = itemSharesOf(paper);
  const tagged = [...shares.values()].reduce((a, b) => a + b, 0);
  return new Map([...shares].map(([id, s]) => [id, (s / tagged) * totalMarks]));
}

/**
 * Builds the selector's view of the course from links and marks. Every link
 * is an AND prerequisite: the extraction doesn't mark OR groups.
 */
export function courseItems(
  items: readonly ParsedItem[],
  links: readonly ParsedLink[],
  marks: ReadonlyMap<string, number>,
  difficulty: ReadonlyMap<string, number>,
): CourseItem[] {
  const byId = new Map<string, CourseItem>(
    items.map((i) => [
      i.id,
      {
        id: i.id,
        marks: marks.get(i.id) ?? 0,
        difficulty: difficulty.get(i.id) ?? 0,
        prerequisites: [],
        dependents: [],
      },
    ]),
  );
  for (const link of links) {
    const to = byId.get(link.to);
    const from = byId.get(link.from);
    if (!to || !from || link.from === link.to) continue;
    to.prerequisites.push({ itemId: link.from });
    from.dependents.push(link.to);
  }
  return [...byId.values()];
}
