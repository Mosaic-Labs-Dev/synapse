# What did Graphusion measure about prerequisites?

**The Graphusion pipeline run with GPT-4o received an overall relation rating of 2.37/3.** This is the figure cited in [ADR-0009](../decisions/0009-map-prerequisite-web.md) and [ADR-0017](../decisions/0017-inferred-links-default-stated-links-boosted.md). A separate experiment measured prerequisite prediction on supplied pairs.

| Experiment | Method | Result |
| --- | --- | --- |
| Prerequisite prediction (§§3.2, 4.1, Table 1) | GPT-4o answered yes or no when asked whether one concept was a prerequisite for another in a supplied LectureBankCD-NLP test pair. | Zero-shot accuracy **0.7980** (79.8%). The separate run with retrieval scored 0.8117. |
| Graph construction (§§3.1, 3.3–3.4, 4.2, Table 2) | The authors ran the Graphusion pipeline with GPT-4o using seed concepts from the abstracts of 4,605 ACL papers (2017–2023). Two domain experts rated the resulting NLP graph on a scale of 1 to 3. | Average **2.92** for concept relevance and specificity, **2.37** for relation correctness across seven relation types, including prerequisites. |

## Evidence and limits

Rui Yang, Boming Yang, Sixun Ouyang, Tianwei She, Aosong Feng, Yuang Jiang, Freddy Lecue, Jinghui Lu and Irene Li (2024). [Graphusion: Leveraging Large Language Models for Scientific Knowledge Graph Fusion and Construction in NLP Education](https://arxiv.org/pdf/2407.10794v1). arXiv preprint 2407.10794v1. Several authors list Smartor Inc. Peer review and conflicts of interest are **unverified**.

**Moderate confidence in the attribution.** On 2026-12-16, the [Markdown transcription](https://github.com/epireve/hdm/blob/71150f93bde4f631ee0a5105d04e0345081f17fe/markdown_papers_backup/yang_2024a/paper.md#L84-L186) and [XML extraction](https://github.com/oeg-upm/GAP-KGE/blob/f58acadc690a7cfd666159345ab14682a7d31c85/data/xml_outputs/2407.10794.tei.xml#L153-L154) agreed on both tables. An [independent check of the v1 PDF](https://github.com/Mosaic-Labs-Dev/vanilla/pull/398#pullrequestreview-6365774619) confirmed the reported values, seven relation types and two raters. All three sources describe the same study.

Appendix F groups ratings by relation type. Figures 8 and 9 have different captions for [concept quality](https://github.com/epireve/hdm/blob/71150f93bde4f631ee0a5105d04e0345081f17fe/markdown_papers_backup/yang_2024a/_page_21_Figure_2.jpeg) and [relation quality](https://github.com/epireve/hdm/blob/71150f93bde4f631ee0a5105d04e0345081f17fe/markdown_papers_backup/yang_2024a/_page_21_Figure_5.jpeg) but print identical values. The figures therefore leave the prerequisite-only relation rating **unverified**.

**Weak evidence for course maps.** GPT-4o beat the supervised BERT baseline (0.7088 accuracy) on supplied pairs in Table 1. Table 2's lower relation rating uses a [different rubric](https://github.com/epireve/hdm/blob/71150f93bde4f631ee0a5105d04e0345081f17fe/markdown_papers_backup/yang_2024a/paper.md#L533-L542) from the concept rating. Neither experiment measured how reliably a model discovers direct prerequisites in a student's lectures, compared stated with inferred links or tested learning outcomes.

The [core extractor](../../packages/core/src/extraction/links.ts) uses a different procedure. It asks for direct prerequisites and records the source separately from [C47 confidence](../parameters.md#c47). The [stated-link boost](../../packages/core/tunables.yaml#L191-L197) remains unset. Neither table supplies a value for [C19](../parameters.md#c19).
