# How many paired students does a simulator verdict need?

[Issue #320](https://github.com/Mosaic-Labs-Dev/vanilla/issues/320) concerns evidence for [ADR-0055](../decisions/0055-simulate-before-shipping-selection-rules.md). The decision requires a rule to beat the current rule under every student model. It leaves open how to handle exam horizons, sampling error and the number of students.

[The reporter](../../packages/sim/src/report.ts) requires a positive lower bound in each compared scenario. [Run 001](../evidence/simulator-run-001.md) describes a weaker rule that allows ties. A confidence interval crossing zero can include both harm and benefit. Allowing that interval to count as a win rewards imprecision.

[The experiment](../../packages/sim/src/experiment.ts) rotates papers by student index and reuses the student seed across horizons within a model. Counting rows as independent students across those horizons would overstate the number of draws. The [pairing audit](203-simulator-pairs.md) also rules out recovering setting-specific sweep intervals from the rounded policy means alone.
