// Records every model call an evaluation makes, including failed and cut-off
// calls, which count against the model (ADR-0158) and can still be billed.
// Keeps no prompt text, reply text or error message: only the step, the
// outcome, the token usage and a hash of the system prompt for the prompt
// versions.

import { createHash } from "node:crypto";
import { TruncatedReplyError, type LlmClient, type LlmUsage } from "../llm/llm.js";

export const EVAL_TASKS = ["extraction", "questionWriting", "marking", "judge"] as const;
export type EvalTask = (typeof EVAL_TASKS)[number];

export type CallOutcome = "ok" | "failed" | "truncated";

export interface EvalCall {
  task: EvalTask;
  step: string;
  outcome: CallOutcome;
  /** sha256 of the system prompt, so a changed prompt shows as a new version. */
  systemSha256: string | null;
  usage: LlmUsage | undefined;
}

export interface UsageTotals {
  calls: number;
  failedCalls: number;
  truncatedCalls: number;
  /** Calls whose provider reported no token usage. Their tokens are missing below. */
  callsWithoutUsage: number;
  inputTokens: number;
  /** Includes thinking or reasoning tokens. */
  outputTokens: number;
  /** Reasoning tokens where the provider reports them apart; null if none did. */
  reasoningTokens: number | null;
}

export class EvalCallLog {
  readonly calls: EvalCall[] = [];

  /** A client that records each call under `task` and the step `step()` names at call time. */
  wrap(llm: LlmClient, task: EvalTask, step: () => string): LlmClient {
    return {
      ...(llm.supportsImages !== undefined && { supportsImages: llm.supportsImages }),
      complete: async (request) => {
        const systemSha256 =
          request.system === undefined
            ? null
            : createHash("sha256").update(request.system).digest("hex");
        const entry = { task, step: step(), systemSha256 };
        try {
          const response = await llm.complete(request);
          this.calls.push({ ...entry, outcome: "ok", usage: response.usage });
          return response;
        } catch (error) {
          const outcome = error instanceof TruncatedReplyError ? "truncated" : "failed";
          this.calls.push({ ...entry, outcome, usage: undefined });
          throw error;
        }
      },
    };
  }

  /** The worst outcome among calls made since `mark`, the length of `calls` before a case. */
  outcomeSince(mark: number): CallOutcome {
    const since = this.calls.slice(mark);
    if (since.some((c) => c.outcome === "truncated")) return "truncated";
    if (since.some((c) => c.outcome === "failed")) return "failed";
    return "ok";
  }

  totals(task?: EvalTask): UsageTotals {
    const totals: UsageTotals = {
      calls: 0,
      failedCalls: 0,
      truncatedCalls: 0,
      callsWithoutUsage: 0,
      inputTokens: 0,
      outputTokens: 0,
      reasoningTokens: null,
    };
    for (const call of this.calls) {
      if (task !== undefined && call.task !== task) continue;
      totals.calls++;
      if (call.outcome === "failed") totals.failedCalls++;
      if (call.outcome === "truncated") totals.truncatedCalls++;
      if (!call.usage) {
        totals.callsWithoutUsage++;
        continue;
      }
      totals.inputTokens += call.usage.inputTokens;
      totals.outputTokens += call.usage.outputTokens;
      if (call.usage.reasoningTokens !== undefined) {
        totals.reasoningTokens = (totals.reasoningTokens ?? 0) + call.usage.reasoningTokens;
      }
    }
    return totals;
  }

  /**
   * The system prompts each step of the model under test used, by step, as
   * `sha256:<hash>`, several joined with `+` in sorted order. Judge calls are
   * left out: they do not decide whether the app's prompts work.
   */
  promptHashes(): Record<string, string> {
    const byStep = new Map<string, Set<string>>();
    for (const call of this.calls) {
      if (call.task === "judge" || call.systemSha256 === null) continue;
      const key = `${call.task}/${call.step}`;
      if (!byStep.has(key)) byStep.set(key, new Set());
      byStep.get(key)!.add(`sha256:${call.systemSha256}`);
    }
    return Object.fromEntries(
      [...byStep.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, hashes]) => [key, [...hashes].sort().join("+")]),
    );
  }
}
