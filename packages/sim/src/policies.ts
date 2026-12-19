// The selection rules compared (ADR-0055). The full rule and its ablations
// call the real selector in core; the baselines are written here.

import {
  chanceCorrect,
  DEFAULT_OPTIONS,
  scoreCandidates,
  type Candidate,
  type PickContext,
  type SelectorOptions,
} from "@vanilla/core";

export const POLICIES = [
  "random",
  "fsrs-due",
  "old-greedy",
  "greedy-no-sampling",
  "full-v0",
  "full-v1",
  "no-prerequisite-credit",
  "no-teaching-switch-costs",
  "flat-format-gains",
] as const;
export type Policy = (typeof POLICIES)[number];

/** Selector options for the rules that use the core selector. */
export function optionsFor(policy: Policy, v1Retention?: number): SelectorOptions {
  switch (policy) {
    case "greedy-no-sampling":
      return { ...DEFAULT_OPTIONS, sampling: "mean" };
    case "full-v1":
      if (v1Retention === undefined) return DEFAULT_OPTIONS;
      if (!(v1Retention > 0 && v1Retention < 1)) {
        throw new RangeError("v1Retention must be between 0 and 1, exclusive");
      }
      return { ...DEFAULT_OPTIONS, plannedRetention: v1Retention };
    case "full-v0":
      return { ...DEFAULT_OPTIONS, projection: "v0" };
    case "no-prerequisite-credit":
      return { ...DEFAULT_OPTIONS, prerequisiteCredit: false };
    case "no-teaching-switch-costs":
      return { ...DEFAULT_OPTIONS, teachingAndSwitchCosts: false };
    case "flat-format-gains":
      return { ...DEFAULT_OPTIONS, formatGains: false };
    default:
      return DEFAULT_OPTIONS;
  }
}

/** The plain format a baseline uses: a text lesson if untaught, else a worded question. */
function plain(candidates: readonly Candidate[], itemId: string): Candidate | undefined {
  return candidates.find(
    (c) =>
      c.itemId === itemId &&
      c.questionFormat === "worded" &&
      (c.lessonFormat === undefined || c.lessonFormat === "text"),
  );
}

/** Picks the next candidate under a rule. Undefined if nothing can be asked. */
export function choose(policy: Policy, ctx: PickContext): Candidate | undefined {
  return chooseFrom(policy, ctx, scoreCandidates(ctx));
}

/**
 * Picks under a rule from candidates already scored for `ctx`, so a batch can
 * take several picks from one scoring call (#469).
 */
export function chooseFrom(
  policy: Policy,
  ctx: PickContext,
  candidates: readonly Candidate[],
): Candidate | undefined {
  if (candidates.length === 0) return undefined;

  switch (policy) {
    case "random": {
      // Random among items whose prerequisites are likely known (the guardrail).
      const ids = [...new Set(candidates.map((c) => c.itemId))];
      return plain(candidates, ids[Math.floor(ctx.random() * ids.length)]!);
    }

    case "fsrs-due": {
      // Most overdue first; when nothing is due, the next new item in course order.
      let due: { id: string; recall: number } | undefined;
      for (const [id, belief] of ctx.beliefs) {
        if (!belief.memory) continue;
        const recall = ctx.settings.fsrs.recallAt(belief.memory, ctx.now);
        if (recall < ctx.options.plannedRetention && (!due || recall < due.recall)) {
          due = { id, recall };
        }
      }
      if (due) {
        const c = plain(candidates, due.id);
        if (c) return c;
      }
      const fresh = [...new Set(candidates.map((c) => c.itemId))]
        .filter((id) => !ctx.beliefs.get(id)?.memory)
        .sort(compareIds);
      return fresh.length > 0 ? plain(candidates, fresh[0]!) : candidates[0];
    }

    case "old-greedy": {
      // Mark weight × mastery gain ÷ time: the gain in the chance right now
      // from one learning step, with no forgetting or exam-day projection.
      let best: Candidate | undefined;
      let bestScore = -Infinity;
      for (const c of candidates) {
        const item = ctx.items.get(c.itemId)!;
        const belief = ctx.beliefs.get(c.itemId)!;
        const step = c.lessonFormat ? ctx.settings.lessonGain : ctx.settings.delta;
        const q = {
          difficulty: item.difficulty,
          discrimination: ctx.settings.discrimination,
          guessing: 0,
        };
        const gain =
          chanceCorrect(belief.ability.mean + step, q) - chanceCorrect(belief.ability.mean, q);
        const score = (item.marks * gain) / c.minutes;
        if (score > bestScore) {
          bestScore = score;
          best = c;
        }
      }
      return best;
    }

    default:
      return candidates[0];
  }
}

/** Orders item IDs like 1.2.10 numerically. */
function compareIds(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}
