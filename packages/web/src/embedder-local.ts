// A local, open-source embedding model, run in Node with Transformers.js.
// No API key and no cost; the model downloads once and is cached (ADR-0026).

import { pipeline, type FeatureExtractionPipeline } from "@huggingface/transformers";
import type { Embedder } from "@synapse/core";

/** Weight precision: q8 is the small quantised model, fp32 the full-precision one. */
export type LocalPrecision = "q8" | "fp32";

export class LocalEmbedder implements Embedder {
  private extractor: Promise<FeatureExtractionPipeline> | null = null;

  constructor(
    readonly model: string = "Xenova/all-MiniLM-L6-v2",
    readonly precision: LocalPrecision = "q8",
    /** Text prefix some models want on inputs; none for MiniLM and BGE on symmetric tasks. */
    private readonly prefix: string = "",
  ) {}

  async embed(texts: string[]): Promise<number[][]> {
    this.extractor ??= pipeline("feature-extraction", this.model, {
      dtype: this.precision,
    }) as Promise<FeatureExtractionPipeline>;
    const extractor = await this.extractor;
    const vectors: number[][] = [];
    // Small batches keep memory steady on large courses.
    for (let i = 0; i < texts.length; i += 64) {
      const batch = texts.slice(i, i + 64).map((t) => this.prefix + t);
      const output = await extractor(batch, { pooling: "mean", normalize: true });
      vectors.push(...(output.tolist() as number[][]));
    }
    return vectors;
  }
}

/**
 * The embedder the pipeline uses: MiniLM-L6, quantised. In the #57 evaluation it
 * matched OpenAI's text-embedding-3-small at finding duplicates (#57), with
 * no API key and no cost.
 */
export function defaultEmbedder(): Embedder {
  return new LocalEmbedder("Xenova/all-MiniLM-L6-v2", "q8");
}
