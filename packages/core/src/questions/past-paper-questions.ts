// Past papers in question generation (#100, #158, ADR-0044): an isomorph of a
// past-paper part, or a new question with past-paper parts as style examples,
// before falling back to the plain generator.
//
// Only papers the student allowed for direct practice are used, for either
// route. Every check a route needs must be available before any model call:
// a route whose value is TBD (C31, C107, C111) or whose check isn't built yet
// (the tag and difficulty checks) is skipped, never run unchecked. After
// generation the paper's choice is read again, so a paper saved for timed
// conditions in the meantime is not used.

import type { MapStore, StoredPaper } from "../db/map-store.js";
import type { QuestionSpec } from "../queue/types.js";
import type { Tunables } from "../tunables/tunables.js";
import {
  checkIsomorph,
  isomorphSource,
  mayShowOriginal,
  type IsomorphCheck,
  type IsomorphChecks,
  type IsomorphDraft,
  type IsomorphSource,
  type IsomorphWithheldReason,
} from "./isomorph.js";
import {
  mayUseAsStyleExamples,
  pickStyleExamples,
  stylePapersFromStore,
  type StyleExample,
} from "./style-examples.js";
import { checkWordingOverlap, optionalNumber } from "./wording-overlap.js";

/** Stored past papers and each part's primary items, by file name then part ID. */
export interface PastPaperSnapshot {
  papers: readonly StoredPaper[];
  primary: ReadonlyMap<string, ReadonlyMap<string, readonly string[]>>;
  /** Parts whose primary item was the model's guess (#539), by file name. */
  guessed: ReadonlyMap<string, ReadonlySet<string>>;
}

export const NO_PAST_PAPERS: PastPaperSnapshot = {
  papers: [],
  primary: new Map(),
  guessed: new Map(),
};

/** The learner's stored papers with their parts' primary items. */
export function readPastPapers(store: MapStore): PastPaperSnapshot {
  const papers = store.paperParts();
  const primary = new Map<string, Map<string, readonly string[]>>();
  const guessed = new Map<string, Set<string>>();
  for (const paper of store.read()?.papers ?? []) {
    primary.set(paper.fileName, new Map(paper.tags.map((t) => [t.partId, t.primary])));
    guessed.set(paper.fileName, new Set(paper.tags.filter((t) => t.guessed).map((t) => t.partId)));
  }
  return { papers, primary, guessed };
}

/** A part an isomorph may be drafted from. */
export interface IsomorphCandidate {
  paperId: string;
  partId: string;
  source: IsomorphSource;
}

/**
 * Parts that test exactly `itemIds` as their primary items, with their own
 * wording kept, from papers allowed for direct practice. Papers saved for
 * timed conditions or with no choice yet are never sources. Parts whose
 * primary item was only guessed are left out: the isomorph keeps those tags.
 */
export function isomorphCandidates(
  snapshot: PastPaperSnapshot,
  itemIds: readonly string[],
): IsomorphCandidate[] {
  const wanted = new Set(itemIds);
  return snapshot.papers.filter(mayShowOriginal).flatMap((paper) =>
    paper.parts.flatMap((part) => {
      const source = isomorphSource(part);
      const primary = snapshot.primary.get(paper.fileName)?.get(part.id) ?? [];
      const sameItems = primary.length === wanted.size && primary.every((id) => wanted.has(id));
      if (!source || source.fullText.trim() === "" || !sameItems) return [];
      if (snapshot.guessed.get(paper.fileName)?.has(part.id)) return [];
      return [{ paperId: paper.fileName, partId: part.id, source }];
    }),
  );
}

/** The isomorph checks not driven by tunables, supplied once they are built. */
export interface IsomorphHooks {
  /** The tag check after generation (ADR-0027). */
  tags?: IsomorphCheck;
  /** The difficulty check against the source (C32, #401). */
  difficulty?: IsomorphCheck;
  /** The isomorph's own difficulty in logits (ADR-0044: its own C4 estimate). */
  estimateDifficulty?: (draft: IsomorphDraft, source: IsomorphSource) => Promise<number>;
}

/** Why a route was skipped before any model call. */
export type SkippedRoute =
  | "isomorph: no source part"
  | "isomorph: wording bound unset (C31)"
  | "isomorph: tag check unavailable"
  | "isomorph: difficulty check unavailable"
  | "isomorph: difficulty estimate unavailable"
  | "style examples: count unset (C107)"
  | "style examples: wording bound unset (C111)"
  | "style examples: none eligible";

export type PastPaperPlan =
  | {
      kind: "isomorph";
      candidate: IsomorphCandidate;
      checks: Required<IsomorphChecks>;
      estimateDifficulty: NonNullable<IsomorphHooks["estimateDifficulty"]>;
      skipped: SkippedRoute[];
    }
  | { kind: "style-examples"; examples: StyleExample[]; bound: number; skipped: SkippedRoute[] }
  | { kind: "plain"; skipped: SkippedRoute[] };

/** An isomorph's wording check against its source (C31): coverage strictly below `bound`. */
export function isomorphWordingCheck(bound: number): IsomorphCheck {
  return async (draft, source) =>
    checkWordingOverlap(source.fullText, draft.prompt, bound) === "distinct";
}

/**
 * Chooses how to generate a question for `itemIds`, without any model call:
 * an isomorph when a source part exists and every check is available, else
 * style examples when C107 and C111 are set and an example is eligible, else
 * the plain generator.
 */
export function planPastPaperQuestion(
  snapshot: PastPaperSnapshot,
  itemIds: readonly string[],
  tunables: Tunables,
  hooks: IsomorphHooks = {},
): PastPaperPlan {
  const skipped: SkippedRoute[] = [];
  const candidate = isomorphCandidates(snapshot, itemIds)[0];
  const wordingBound = optionalNumber(tunables, "C31");
  if (!candidate) skipped.push("isomorph: no source part");
  else {
    if (wordingBound === null) skipped.push("isomorph: wording bound unset (C31)");
    if (!hooks.tags) skipped.push("isomorph: tag check unavailable");
    if (!hooks.difficulty) skipped.push("isomorph: difficulty check unavailable");
    if (!hooks.estimateDifficulty) skipped.push("isomorph: difficulty estimate unavailable");
    if (wordingBound !== null && hooks.tags && hooks.difficulty && hooks.estimateDifficulty) {
      return {
        kind: "isomorph",
        candidate,
        checks: {
          tags: hooks.tags,
          wording: isomorphWordingCheck(wordingBound),
          difficulty: hooks.difficulty,
        },
        estimateDifficulty: hooks.estimateDifficulty,
        skipped,
      };
    }
  }

  const count = optionalNumber(tunables, "C107");
  const bound = optionalNumber(tunables, "C111");
  if (count === null) skipped.push("style examples: count unset (C107)");
  if (bound === null) skipped.push("style examples: wording bound unset (C111)");
  if (count !== null && bound !== null) {
    const papers = stylePapersFromStore(snapshot.papers, snapshot.primary);
    const examples = pickStyleExamples(papers, itemIds, count);
    if (examples.length > 0) return { kind: "style-examples", examples, bound, skipped };
    skipped.push("style examples: none eligible");
  }
  return { kind: "plain", skipped };
}

/** Why a generated question was not used, so the plain generator ran instead. */
export type PastPaperFallback =
  | `isomorph: ${IsomorphWithheldReason}`
  | "isomorph: generation failed"
  | "isomorph: paper no longer allowed"
  | "style examples: generation failed"
  | "style examples: wording overlaps an example"
  | "style examples: wording check unavailable"
  | "style examples: paper no longer allowed";

export interface PastPaperSteps<T extends { spec: QuestionSpec }> {
  /** The plain generator: the fallback. */
  plain(): Promise<T>;
  /** The plain generator's prompt with style examples added. */
  styled(examples: readonly StyleExample[]): Promise<T>;
  /** Drafts an isomorph of `source`. */
  isomorph(source: IsomorphSource): Promise<IsomorphDraft>;
  /** Turns a checked isomorph into the caller's result. May throw to reject it. */
  fromIsomorph(draft: IsomorphDraft, difficulty: number): T;
  /** The papers as stored now, read again after generation. */
  reread(): PastPaperSnapshot;
}

export interface PastPaperResult<T> {
  result: T;
  route: PastPaperPlan["kind"];
  /** Set when a route ran but its question was not used. */
  fallback?: PastPaperFallback[];
}

/**
 * Runs `plan`. A question that fails a check, or whose paper is no longer
 * allowed, is dropped and the plain generator runs instead. Errors from the
 * plain generator propagate as before.
 */
export async function generateWithPastPapers<T extends { spec: QuestionSpec }>(
  plan: PastPaperPlan,
  steps: PastPaperSteps<T>,
): Promise<PastPaperResult<T>> {
  let fallback: PastPaperFallback[] = [];
  if (plan.kind === "isomorph") {
    const { candidate } = plan;
    try {
      const draft = await steps.isomorph(candidate.source);
      const verdict = await checkIsomorph(draft, candidate.source, plan.checks);
      if (verdict.status === "withheld") {
        fallback = verdict.reasons.map((r) => `isomorph: ${r}` as const);
      } else {
        const difficulty = await plan.estimateDifficulty(draft, candidate.source);
        const result = steps.fromIsomorph(draft, difficulty);
        const allowed = steps
          .reread()
          .papers.some((paper) => paper.fileName === candidate.paperId && mayShowOriginal(paper));
        if (allowed) return { result, route: "isomorph" };
        fallback = ["isomorph: paper no longer allowed"];
      }
    } catch {
      fallback = ["isomorph: generation failed"];
    }
  } else if (plan.kind === "style-examples") {
    try {
      const result = await steps.styled(plan.examples);
      const verdicts = plan.examples.map((example) =>
        checkWordingOverlap(example.text, visibleText(result.spec), plan.bound),
      );
      if (verdicts.includes("overlaps")) {
        fallback = ["style examples: wording overlaps an example"];
      } else if (verdicts.includes("unavailable")) {
        fallback = ["style examples: wording check unavailable"];
      } else {
        const now = stylePapersFromStore(steps.reread().papers).filter(mayUseAsStyleExamples);
        const allowed = plan.examples.every((e) => now.some((paper) => paper.id === e.paperId));
        if (allowed) return { result, route: "style-examples" };
        fallback = ["style examples: paper no longer allowed"];
      }
    } catch {
      fallback = ["style examples: generation failed"];
    }
  }
  const result = await steps.plain();
  return fallback.length ? { result, route: "plain", fallback } : { result, route: "plain" };
}

/** Everything the learner sees of a question: its prompt and any options. */
function visibleText(spec: QuestionSpec): string {
  return spec.format === "multiple-choice"
    ? [spec.prompt, ...spec.options].join("\n")
    : spec.prompt;
}
