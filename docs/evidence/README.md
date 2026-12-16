# Evidence

Results that design decisions can point to: simulator runs, backtests and other experiments. Each entry says what was run, on which code, with which values, and what it can and can't tell us. Later runs build on earlier ones; they don't overwrite them.

**Caution for runs 001 and 002.** Each paired verdict in the archived sweep reports covers just one cell despite multiple settings per policy. Treat those comparisons as unresolved until regenerated. See [the pairing audit and recovery steps](../research/203-simulator-pairs.md#archived-sweeps).

| Entry | Date | What it is |
| --- | --- | --- |
| [Simulator run 001](simulator-run-001.md) | 2026-12-15 | First comparison of selection rules on simulated students (ADR-0055). World values were guesses; treat verdicts as provisional. |
| [Simulator run 002](simulator-run-002.md) | 2026-12-15 | Rerun with several world settings changed together. The core score holds. Thompson sampling and teaching costs reverse. |
| [Difficulty noise in run 002](simulator-run-002-difficulty.md) | 2026-12-16 | Clarifies why SD 1.17 is a scenario assumption and what the sampling comparison can tell us. |
