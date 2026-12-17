# Builder brief for #764

Mirror the chat behaviour from #741 (placement), #759 (stop rule, chat_study_sessions) and #723 (planner) in packages/web practice.ts and study-page.ts. Reuse the core functions; do not copy logic into web. Shared presentation goes in packages/ui.

Other builders are running in parallel on other issues. Keep to the files this issue needs. Never edit a merged migration; a new one takes the next number above the highest in packages/core/migrations/ (0073 today) and may be renumbered at merge. No co-author lines in commits.
