# Can a first answer help predict an untested skill?

[Research question #306](https://github.com/Mosaic-Labs-Dev/vanilla/issues/306) · Simulation protocol

Measure two outcomes separately. Predict each first response before observing it, with the same unassisted history for every method. Then let each method select practice and compare expected marks on an unseen exam per minute. A change in selection can change which skills are tested, making raw prediction errors on these histories difficult to compare.

Use the [variance and graph controls](350-ability-correlation.md) and [paired rotations](320-simulator-intervals.md). Cross topic sharing, direct prerequisite effects and a second hop. The separate controls are experiments only. [ADR-0038](../decisions/0038-untested-items-stay-uncertain.md) requires that an untested item retain its uncertainty. Measure its starting mean and spread separately from changes on items already tested.
