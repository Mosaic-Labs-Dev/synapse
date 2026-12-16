# When does a learner skip an offered question?

An explicit pass on a displayed question differs from a missed day, an unanswered question at session end and a request for help. [#501](https://github.com/Mosaic-Labs-Dev/vanilla/issues/501) asks how to simulate the first event when comparing future offers in [#498](https://github.com/Mosaic-Labs-Dev/vanilla/issues/498).

The [existing simulator](../../packages/sim/src/simulate.ts) draws attendance once a day. It answers both ordinary questions and the extra question at the end of a session. A skipped day cannot tell us how often the same question would be skipped twice.
