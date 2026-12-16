# May a generated question be shown again word for word?

[Research #430](https://github.com/Mosaic-Labs-Dev/vanilla/issues/430) · [Content cache #150](https://github.com/Mosaic-Labs-Dev/vanilla/issues/150) · [ADR-0093](../decisions/0093-question-irt-inputs.md)

**Reuse prepared, unseen questions. Do not serve an exposed question as a new exercise.** A student can revisit a lesson or look at history without creating a scored turn. A delivery retry still belongs to its original turn. This conservative proposal is team judgement. Its effect on [exam marks per study minute](../decisions/0003-objective-exam-marks-per-minute.md) is **unverified**.

The same skill can be worth practising again even when the same question is a poor way to measure it. Practising a question can help on a different test. Remembering the particular answer can also make performance look better than it would on an unseen problem. Those effects can coexist. Neither a waiting period nor a numerical correction is justified here.
