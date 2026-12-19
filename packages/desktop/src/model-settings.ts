// The student's provider and model choice (#126). Not a secret: it is kept in a
// plain JSON file beside the app's data. The API key is never written here; it
// lives only in the KeyStore.

import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { LLM_PROVIDERS, type LlmProvider } from "@vanilla/core";

export interface SavedModelSettings {
  provider: LlmProvider;
  /** The chosen model for each provider, so switching provider keeps each choice. */
  models: Partial<Record<LlmProvider, string>>;
}

export interface ModelSettingsFile {
  read(): Promise<string | null>;
  write(text: string): Promise<void>;
}

const FALLBACK: SavedModelSettings = { provider: "anthropic", models: {} };

/** Reads what a file holds, keeping only known providers and string model IDs. */
export function parseSettings(text: string | null): SavedModelSettings {
  if (!text) return { ...FALLBACK, models: {} };
  try {
    const raw = JSON.parse(text) as { provider?: unknown; models?: unknown };
    const provider = LLM_PROVIDERS.find((p) => p === raw.provider) ?? FALLBACK.provider;
    const models: Partial<Record<LlmProvider, string>> = {};
    const stored = (raw.models ?? {}) as Record<string, unknown>;
    for (const p of LLM_PROVIDERS) {
      const model = stored[p];
      if (typeof model === "string" && model.length > 0) models[p] = model;
    }
    return { provider, models };
  } catch {
    return { ...FALLBACK, models: {} };
  }
}

export class ModelSettings {
  constructor(private readonly file: ModelSettingsFile) {}

  async get(): Promise<SavedModelSettings> {
    try {
      return parseSettings(await this.file.read());
    } catch {
      return { ...FALLBACK, models: {} };
    }
  }

  async setProvider(provider: LlmProvider): Promise<void> {
    const current = await this.get();
    await this.file.write(JSON.stringify({ ...current, provider }));
  }

  async setModel(provider: LlmProvider, model: string): Promise<void> {
    const current = await this.get();
    await this.file.write(
      JSON.stringify({ ...current, provider, models: { ...current.models, [provider]: model } }),
    );
  }
}

export function modelSettingsFile(path: string): ModelSettingsFile {
  return {
    async read() {
      try {
        return await readFile(path, "utf8");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw error;
      }
    },
    async write(text) {
      await mkdir(dirname(path), { recursive: true });
      const temporary = `${path}.${randomUUID()}.tmp`;
      try {
        await writeFile(temporary, text, { mode: 0o600 });
        await rename(temporary, path);
      } catch (error) {
        await rm(temporary, { force: true });
        throw error;
      }
    },
  };
}
