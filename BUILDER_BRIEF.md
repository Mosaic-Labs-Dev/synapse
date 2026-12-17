# Builder brief for #461

Response time handling from #144 is the model to follow. Keep the change to the attempt store, its migration, the web answer flow and tests.

Other builders are running in parallel on other issues. Keep to the files this issue needs. Never edit a merged migration; a new one takes the next number above the highest in packages/core/migrations/ (0073 today) and may be renumbered at merge. No co-author lines in commits.
