# ADR-0073: Embed items with a small local model, not an API

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** None

## Context

Merging duplicate items shortlists candidates by embedding ([ADR-0026](0026-embeddings-shortlist-then-llm-judge.md), [ADR-0050](0050-extraction-pipeline.md) step 3). Development used OpenAI's `text-embedding-3-small`. But Anthropic has no embedding model, so a student with only an Anthropic key couldn't merge with embeddings, and ADR-0026 already planned a small open-source model. V asked for local models to be compared with OpenAI's, and to switch entirely if one matched (2026-12-15).

## Decision

We will embed items with **all-MiniLM-L6-v2, quantised (q8)**, run locally in Node with [Transformers.js](https://huggingface.co/docs/transformers.js). It replaces OpenAI embeddings everywhere in the pipeline. The model (22 MB) downloads on first use and is cached.

**Evidence, from Electronics B (583 items, 53 duplicates the LLM judge accepted in the OpenAI run).** "Found" means the surviving item was among the duplicate's 10 nearest earlier items (C8). Those duplicates were found partly through OpenAI's embeddings, so this test favours OpenAI.

| Model | Found in top 10 | Top 5 | Nearest | Time for 583 items |
| --- | --- | --- | --- | --- |
| OpenAI text-embedding-3-small | 98% | 94% | 70% | 1.4 s (API) |
| MiniLM-L6, quantised | **100%** | **100%** | 60% | **1.2 s** |
| MiniLM-L6, full precision | 100% | 100% | 62% | 2.3 s |
| BGE-small, quantised | 98% | 96% | 68% | 2.0 s |
| BGE-small, full precision | 98% | 98% | 68% | 4.3 s |

A full merge run with the quantised MiniLM gave 62 merges, the same as with OpenAI, and 59 of them were identical pairs.

## Alternatives considered

- **Keep OpenAI embeddings:** under $0.001 per course, but needs an OpenAI key, which Anthropic-only students don't have.
- **BGE-small:** similar quality, but slower and larger (33 MB quantised).
- **Full-precision weights:** no better at finding duplicates here, and four times the size (87 MB).

## Consequences

- Works with any LLM provider, offline, at no cost.
- **Install size:** Transformers.js brings ONNX Runtime, about 700 MB of `node_modules` for all platforms. That's a development cost; a packaged desktop app would ship only its own platform's runtime.
- The first run downloads the model, so it needs internet access once.
- The comparison is one course, with the LLM's merges as the reference, not hand-checked ones. Re-check on labour economics when it is fully extracted.

## Sources

- Reimers & Gurevych (2019). Sentence-BERT. https://arxiv.org/abs/1908.10084 (the family all-MiniLM-L6-v2 comes from)
- all-MiniLM-L6-v2 model card: https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2
- Transformers.js: https://huggingface.co/docs/transformers.js
- The measurements above: our own, from `npm run extract:embedder-compare` (#57).
