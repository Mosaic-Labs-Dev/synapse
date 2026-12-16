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

- Over HTTP, require a private access key on every request, sent as `Authorization: Bearer <key>`. The local stdio server needs no key.
- Issue **one key per student**. `npm run mcp:add-student` creates a student and prints their key once. The store can also give a student who already holds a key another one (for example one per device) and revoke a single key, but no command does either yet (#615). A revoked key keeps its row, marked `revoked_at`, so the store still knows that learner was issued a key.
- Keep the local stdio student apart from self-hosted students. The stdio student is the earliest learner who was never issued a key, and is created if there is none. They can never be given a key, so no access key reaches their record, even when stdio and HTTP share one database ([ADR-0006](0006-per-student-data-only.md)).
- Store only a SHA-256 digest of each key in the SQLite store, in `access_keys` with the student's `learner_id` ([ADR-0069](0069-sqlite-store-portable-to-postgres.md)). The key is 32 random bytes ([A28](../parameters.md#a28)), so a fast unsalted digest is enough; a password hash is meant for low-entropy secrets. OWASP says the same of random token verifiers: "A fast hash is sufficient for these random verifiers; password hashing algorithms are unnecessary." (Session Management Cheat Sheet, "Server-Side Session Token Storage").
- Identify the student from the key alone. The HTTP guard passes the student's ID to the MCP handler as `authInfo.clientId`. If it is missing, the HTTP server factory throws instead of falling back to the stdio student.
- Answer only to hostnames the self-hoster lists (`SYNAPSE_ALLOWED_HOSTS`, default localhost), check a browser `Origin` against `SYNAPSE_ALLOWED_ORIGINS`, as the MCP transport specification requires, and listen on loopback unless `SYNAPSE_BIND_HOST` says otherwise.

## Alternatives considered

- **One student per server, one shared key:** simplest, but ADR-0068 expects people to self-host for others, and a shared key gives every student everyone's records.
- **Keys in an environment variable or config file:** no migration, but keys would sit in plain text next to the server, and adding a student would mean a restart.
- **OAuth / MCP authorization:** the route for an official hosted server, deferred with ADR-0061 and tracked in #50.

## Consequences

- A self-hoster must hand each student their key safely; it can't be shown again. Until the commands exist (#615), replacing or revoking a key means calling `AccessKeys` from code.
- Some clients may not accept a static bearer credential (noted for ChatGPT in ADR-0062 and ADR-0068). Those clients can't use a self-hosted server under this design.
- The JSON status data keeps the key `local` for the stdio student and uses the learner ID over HTTP.
- Rollback: withdraw the guard and the `add-student` script through a reviewed PR, and add a migration that drops `access_keys`. Merged migrations stay.

## Sources

- MCP specification 2025-06-18, Transports, security warning (validate `Origin`, bind to localhost, authenticate): https://modelcontextprotocol.io/specification/2025-06-18/basic/transports#security-warning
- OWASP Session Management Cheat Sheet, https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html: "Session ID Entropy" (session IDs need at least 64 bits) and "Server-Side Session Token Storage" (stored verifiers need "at least 128 bits of entropy; prefer 160 bits or more"; "A fast hash is sufficient for these random verifiers").
- One key per student rather than per server is team judgement, no source.
