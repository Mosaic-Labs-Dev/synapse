# How much ability do related items share?

**Proposed research for [#350](https://github.com/Mosaic-Labs-Dev/vanilla/issues/350).** For a student at the start of a course, how much more alike are two item abilities if the items share a topic? After accounting for topic, is there extra association at one or two prerequisite hops? [#306](https://github.com/Mosaic-Labs-Dev/vanilla/issues/306) owns implementation and comparisons of tutor settings.

## What the existing simulator assumes

In [makeStudent](../../packages/sim/src/students.ts), initial ability is a student level plus a shared topic deviation plus an independent item deviation. Call their SDs S, T and I. Under these draws, for distinct items and a fixed student level, variance is T² + I². Covariance is T² within a topic and zero between topics. Consequently the within-topic correlation over repeated draws is T² / (T² + I²). Holding the topic deviation fixed as well leaves independent item residuals regardless of graph distance. Across students, add S² to both covariance and variance before taking the ratio.

The [existing guesses](../evidence/simulator-run-001.md) S = T = 0.5 and I = 0.8 therefore imply 25/89 within a topic at fixed student level, versus 50/114 within and 25/114 between across students. These are model implications. They cannot establish what sharing works for exam preparation.

The wrong-prerequisites variant shifts roots down one logit and can add hidden links within topics. Condition on the graph and remove the root shift before comparing residuals. [A8](../parameters.md#a8) multiplies recall chances when scoring the exam. A dependence in exam outcomes can arise even when the starting item deviations are independent.
