# What should projection v1 assume about future reviews?

[Issue #284](https://github.com/Mosaic-Labs-Dev/vanilla/issues/284) asks how to forecast reviews before a planner exists. The [selector](../../packages/core/src/selector/score.ts) compares asking now with waiting. A forecast can change that choice even when it never schedules a review.

The experiment varies only the planned retention of the full v1 selector. It compares expected marks on the same simulated exam with [v0 and a fixed FSRS due-only policy](../../packages/sim/src/policies.ts). The [B7](../parameters.md#b7) scheduling decision and the no-date [rolling window](../decisions/0046-no-exam-date-long-term-retention.md) remain in force.
