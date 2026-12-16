# Research index

Each note distinguishes measurements, published findings and proposals. Links to the reviewed snapshots remain usable before integration and after topic branches disappear. Read the [evidence archive](../evidence/README.md) for historical runs and the [parameter register](../parameters.md) for the status of each value.

| Question | Evidence and application | Limits and next check |
| --- | --- | --- |
| [Which simulation rows belong together?](https://github.com/Mosaic-Labs-Dev/vanilla/blob/b29386f/docs/research/203-simulator-pairs.md) | Reversing eight synthetic rows reversed the old pooled verdict. [#213](https://github.com/Mosaic-Labs-Dev/vanilla/pull/213) separates conditions and pairs each student on the same held-out paper. | The [run 002 sweeps](../evidence/simulator-run-002/report-sweeps.md) show seven settings but one paired cell. Regenerate comparisons from the original rows before relying on them. |
| [What does a mark tell us about recall?](https://github.com/Mosaic-Labs-Dev/vanilla/blob/f33c505/docs/research/166-fsrs-grades.md) | [#214](https://github.com/Mosaic-Labs-Dev/vanilla/pull/214) compares the Anki and FSRS contracts, public benchmark aggregates, language learning and latency studies. Test Good or Again on clear existing memories. | Self-ratings can carry more information. No verified time threshold maps exam answers to four grades. Defer ambiguous updates. [#205](https://github.com/Mosaic-Labs-Dev/vanilla/issues/205) covers the first review. |
| [Which desktop shell can reuse core?](https://github.com/Mosaic-Labs-Dev/vanilla/blob/dfb2f25/docs/research/125-desktop-shell.md) | [#212](https://github.com/Mosaic-Labs-Dev/vanilla/pull/212) compares Electron with Tauri plus Node. A Linux utility process exercised the shared SQLite store and tunables. | Component sizes exclude complete app packaging. Check installers, keychains, signing and updates on each platform before adoption. |

For a new entry, follow the [research guide](../agents/research-needed.md). Cite the source version, access date, methods, sample, possible conflicts, transfer limits and confidence. Keep unavailable material explicitly unverified.
