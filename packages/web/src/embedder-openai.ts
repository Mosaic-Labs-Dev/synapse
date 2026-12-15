// Embeddings for the merge shortlist, through the OpenAI API, for development.
// ADR-0026 plans a small open-source model on our own server instead.

import OpenAI from "openai";
import type { Embedder } from "@synapse/core";

export const DEFAULT_EMBEDDING_MODEL = "text-embedding-3-small";

export class OpenAiEmbedder implements Embedder {
  private readonly client: OpenAI;

  constructor(
    apiKey: string,
    private readonly model: string = DEFAULT_EMBEDDING_MODEL,
  ) {
    this.client = new OpenAI({ apiKey });
  }

  async embed(texts: string[]): Promise<number[][]> {
    const vectors: number[][] = [];
    // The API takes up to 2,048 inputs per request.
    for (let i = 0; i < texts.length; i += 2048) {
      const response = await this.client.embeddings.create({
        model: this.model,
        input: texts.slice(i, i + 2048),
      });
      vectors.push(...response.data.map((d) => d.embedding));
    }
    return vectors;
  }
}

/** An embedder when an OpenAI key is set, else null (merging then uses labels only). */
export function embedderFromEnv(env: NodeJS.ProcessEnv = process.env): Embedder | null {
  return env.OPENAI_API_KEY ? new OpenAiEmbedder(env.OPENAI_API_KEY) : null;
}
