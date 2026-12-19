# ADR-0126: One private access key per student on a self-hosted server

- **Status:** Proposed (pending human review)
- **Date:** 2026-12-16
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** None
- **Parameters:** [A28](../parameters.md#a28)

## Context

For now the MCP server runs locally or self-hosted only ([ADR-0068](0068-local-and-self-hosted-only-for-now.md)), and a self-hosted server is protected by a private access key ([ADR-0062](0062-local-by-default-hosted-option.md)). ADR-0068 allows one person to self-host a server for others, so one server may serve several students. Our own sign-in for an official hosted server is deferred ([ADR-0061](0061-student-sign-in.md), #50). #12 asks how a self-hosted server maps access keys to students. Until now the server served one fixed local student and answered only to localhost.

## Decision

We will (proposed):

- Over HTTP, require a private access key on every MCP request, sent as `Authorization: Bearer <key>`. The local stdio server needs no key.
- Issue **one key per student**. `npm run mcp:add-student` creates a student and prints their key once. `npm run mcp:add-key -- --student <id>` gives a student who already holds a key another one (for example one per device) and refuses the local stdio student. `npm run mcp:revoke-key -- --key` revokes one key, read from standard input or a prompt rather than the command line; `npm run mcp:revoke-key -- --student <id>` revokes every live key that student holds (#615). A revoked key keeps its row, marked `revoked_at`, so the store still knows that learner was issued a key.
- Keep the local stdio student apart from self-hosted students. Stdio uses the sole learner who has never held a key and creates one if there is none. When [import](../../packages/core/src/db/README.md#moving-a-learner-to-another-machine) leaves several eligible learners, require an explicit local ID. Choosing by ID order can silently switch records ([regression test](../../packages/mcp/test/server.test.ts), [#560](https://github.com/Mosaic-Labs-Dev/vanilla/pull/560)). The local student can never be given a key, so no access key reaches their record, even when stdio and HTTP share one database ([ADR-0006](0006-per-student-data-only.md)).
- Store only a SHA-256 digest of each key in the SQLite store, in `access_keys` with the student's `learner_id` ([ADR-0069](0069-sqlite-store-portable-to-postgres.md)). The key is 32 random bytes ([A28](../parameters.md#a28)), so a fast unsalted digest is enough; a password hash is meant for low-entropy secrets. OWASP says the same of random token verifiers: "A fast hash is sufficient for these random verifiers; password hashing algorithms are unnecessary." (Session Management Cheat Sheet, "Server-Side Session Token Storage").
- Identify the student from the key alone. The HTTP guard passes the student's ID to the MCP handler as `authInfo.clientId`. If it is missing, the HTTP server factory throws instead of falling back to the stdio student.
- Answer only to hostnames the self-hoster lists (`VANILLA_ALLOWED_HOSTS`, default localhost), check a browser `Origin` against `VANILLA_ALLOWED_ORIGINS`, as the MCP transport specification requires, and listen on loopback unless `VANILLA_BIND_HOST` says otherwise.

## Alternatives considered

- **One student per server, one shared key:** simplest, but ADR-0068 expects people to self-host for others, and a shared key gives every student everyone's records.
- **Keys in an environment variable or config file:** no migration, but keys would sit in plain text next to the server, and adding a student would mean a restart.
- **OAuth / MCP authorization:** the route for an official hosted server, deferred with ADR-0061 and tracked in #50.

## Consequences

- A self-hoster must hand each student their key safely; it can't be shown again. A lost key is revoked with `mcp:revoke-key` and replaced with `mcp:add-key` (#615).
- Some clients may not accept a static bearer credential (noted for ChatGPT in ADR-0062 and ADR-0068). Those clients can't use a self-hosted server under this design.
- The JSON status data keeps the key `local` for stdio. HTTP reads one record per learner in a separate directory. Its course list and paper shares are restricted to that record. Only the local adapter reads host folders. Study tools use the learner from the authenticated request across asynchronous calls ([Node.js AsyncLocalStorage](https://nodejs.org/api/async_context.html#class-asynclocalstorage)).
- An [allowed browser preflight](https://developer.mozilla.org/en-US/docs/Glossary/Preflight_request) can negotiate POST headers without authentication. It never reaches an MCP handler.
- Require HTTPS beyond loopback ([RFC 6750 section 5.3](https://datatracker.ietf.org/doc/html/rfc6750#section-5.3)). Do not share a static connector across students. [Claude Team and Enterprise](https://claude.com/docs/connectors/building/authentication#static-credentials-in-request-headers) send the owner's credential for every member, giving all of them the same record.
- To withdraw HTTP support, stop the listener and run `new AccessKeys(db).revokeAll()` on the server database. Keep the `access_keys` table, its revoked rows and the local learner filter together. Dropping them exposes private records to local tools. Keep the HTTP folder separate. Never open this database with a pre-key server or restart without the guard.

## Sources

- MCP specification 2025-06-18, Transports, security warning (validate `Origin`, bind to localhost, authenticate): https://modelcontextprotocol.io/specification/2025-06-18/basic/transports#security-warning
- OWASP Session Management Cheat Sheet, https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html: "Session ID Entropy" (session IDs need at least 64 bits) and "Server-Side Session Token Storage" (stored verifiers need "at least 128 bits of entropy; prefer 160 bits or more"; "A fast hash is sufficient for these random verifiers").
- One key per student rather than per server is team judgement, no source.
