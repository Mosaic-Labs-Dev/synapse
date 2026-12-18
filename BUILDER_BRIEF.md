# Brief: build issue #144

Read issue #144 (`gh issue view 144 --comments`), every ADR it links and the rows in `docs/parameters.md` it touches. Follow AGENTS.md.

Web already measures answer time on the client and sends `responseTimeMs`. Chat (`packages/core/src/chat-study.ts` around line 291) measures from server publish to answer, which counts model latency and waiting. Fix: measure in the chat widget (MCP Apps widget in `packages/mcp`, shared UI per ADR-0064) from first render of the question to send, with a monotonic clock (`performance.now()`), and pass it with the answer; the server uses it when supplied and valid. When no widget timing is available (plain-text chat answer), store the time as unknown rather than the server-side gap, and make sure B10/B4 consumers skip unknown times. Share one helper between web and chat.

General rules:
- First check what dev already does for this issue; build only what is missing and say what was already there.
- Check edge cases and write a test for each before finishing.
- No invented values: anything without a source is read from `packages/core/tunables.yaml` as TBD with a `docs/parameters.md` row and a linked `research-needed` issue noted in your final message.
- Schema changes are a new migration numbered above the highest in `packages/core/migrations/`.
- `npm run check` must pass. Remove this file with `git rm` in your first commit. Conventional Commits.
- Final message: what was already there, what you built, edge cases tested, anything left for a person.
