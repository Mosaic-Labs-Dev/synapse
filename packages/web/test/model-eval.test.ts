import { mkdtemp, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EvaluatedModelEntry, ModelEvalResult, type LlmClient } from "@vanilla/core";
import { evalModels, evalSensitivity, EvalUsageError } from "../src/model-eval.js";

const KEY = "sk-test-NEVER-PRINT-THIS-0123456789";

describe("npm run eval:models (#831)", () => {
  it("never writes or prints the key, and counts failed calls as failures", async () => {
    const out = await mkdtemp(join(tmpdir(), "vanilla-eval-"));
    const lines: string[] = [];
    const seen: { provider: string; apiKey: string; model: string }[] = [];
    // A provider error that echoes the key: it must not reach any output.
    const failing: LlmClient = {
      async complete() {
        throw new Error(`401 invalid key ${KEY}`);
      },
    };
    const { result, jsonPath, markdownPath } = await evalModels(
      ["--provider", "anthropic", "--model", "claude-test", "--out", out],
      {
        env: { ANTHROPIC_API_KEY: KEY },
        client: (input) => {
          seen.push(input);
          return failing;
        },
        log: (line) => lines.push(line),
        now: new Date("2026-12-18T12:00:00Z"),
      },
    );
    expect(seen).toEqual([{ provider: "anthropic", apiKey: KEY, model: "claude-test" }]);
    expect(result.entry.passRates).toEqual({ extraction: 0, questionWriting: 0, marking: 0 });
    expect(result.usage.total.failedCalls).toBe(result.usage.total.calls);

    const files = await readdir(out);
    expect(files.sort()).toEqual([
      "anthropic-claude-test-2026-12-18.json",
      "anthropic-claude-test-2026-12-18.md",
    ]);
    const json = await readFile(jsonPath, "utf8");
    const markdown = await readFile(markdownPath, "utf8");
    for (const text of [json, markdown, lines.join("\n")]) expect(text).not.toContain(KEY);
    const parsed = ModelEvalResult.parse(JSON.parse(json));
    expect(EvaluatedModelEntry.parse(parsed.entry)).toMatchObject({
      id: "claude-test",
      runDate: "2026-12-18",
    });

    const { report } = await evalSensitivity([jsonPath, "--marking", "0.5"]);
    expect(report).toContain("| 50.0% | none |");
  });

  it("refuses to run without the provider's key or a model", async () => {
    await expect(evalModels(["--provider", "openai", "--model", "m"], { env: {} })).rejects.toThrow(
      new EvalUsageError("OPENAI_API_KEY is not set."),
    );
    await expect(evalModels(["--provider", "anthropic"], { env: {} })).rejects.toBeInstanceOf(
      EvalUsageError,
    );
    await expect(evalSensitivity(["x.json", "--marking", "2"])).rejects.toBeInstanceOf(
      EvalUsageError,
    );
  });
});
