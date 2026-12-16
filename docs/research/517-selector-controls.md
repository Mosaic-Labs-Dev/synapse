# What does a fixed-seed selector check catch?

[Research #517](https://github.com/Mosaic-Labs-Dev/vanilla/issues/517) supports a human decision before [#177](https://github.com/Mosaic-Labs-Dev/vanilla/issues/177). A changed output and a loss in exam marks are different observations. Test them separately.

## Comparison specified before measurement

Use the [two-paper simulator fixture](../../packages/sim/test/sim.test.ts#L15-L55), the evidence world, two students, four days, fixed breaks, full-v1, the six student models and seeds 3 and 5 from the [existing tests](../../packages/sim/test/sim.test.ts#L123-L169). Turn off the optional closing question. Pair by seed, scenario, student and paper. Require one complete, finite result per key.

Compare the incumbent with a reordered replay and with a selector that takes the lowest ranked candidate every time. Count choices with strictly lower scores. Compare canonical exact outcomes against a test for a loss in mean exam marks within each seed and model. Report the largest tolerance that would still detect a loss as a boundary, without fitting a threshold to the observed results. Keep computation time separate from end-to-end runtime.
