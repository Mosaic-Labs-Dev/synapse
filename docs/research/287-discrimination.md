# Can one slope represent all questions?

[#287](https://github.com/Mosaic-Labs-Dev/vanilla/issues/287) asks whether to change [C13](../parameters.md#c13) before applying [stored part marks](https://github.com/Mosaic-Labs-Dev/vanilla/issues/165). The current 1.0 is a fixed baseline under [ADR-0010](../decisions/0010-student-model-irt.md), **unverified**.

## What the scale means

[Core](../../packages/core/src/model/irt.ts) uses
`p = g + (1 − g) logistic(a (θ − b))`.
C13 is the coefficient a on the ability gap. At θ = b, the probability is (1 + g)/2 and the derivative is (1 − g)a/4. With a = 1 that derivative is 0.25 for free text and 0.1875 for four options ([A1](../parameters.md#a1)). A format difference in the raw derivative can occur even when a is identical.

If a paper writes `D a (θ − b)`, take the product D × a. If one of its ability units spans s model units, divide that product by s. A shift of origin cancels from the gap. A prior width of [B1](../parameters.md#b1) describes uncertainty about one ability. It supplies no conversion from the spread of abilities across a test population.

With an unknown gap, multiplying both θ and b by s > 0 and dividing a by s leaves every p unchanged. Even with a known nonzero gap, a single binary outcome gives a monotone likelihood for a, and at zero gap the likelihood is flat. A shared slope could be tested against repeated outcomes at independently anchored, varying gaps for one student. Treating the tutor's own changing estimates as those anchors risks measuring errors in ability, [difficulty](155-question-difficulty.md) or forgetting. [ADR-0006](../decisions/0006-per-student-data-only.md) rules out pooling learners to calibrate questions.

## What a comparison must hold fixed

The [selector](../../packages/core/src/selector/score.ts) reads C13 separately from stored-question updates. Changing the global value in [the simulator](../../packages/sim/src/simulate.ts) also changes the simulated answers, lesson target conversion, prerequisite chances and [exam scoring](../../packages/sim/src/students.ts). Compare tutor settings on the same latent abilities, true item slopes, questions and exam. Compare updates on identical observations first. Then let picks diverge, holding the world and available time fixed.
