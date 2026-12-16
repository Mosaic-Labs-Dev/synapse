# ADR-0061: On the official hosted server, students sign in with their own Synapse account, not their AI provider's identity

- **Status:** Accepted, on hold: deferred until there is demand ([ADR-0068](0068-local-and-self-hosted-only-for-now.md))
- **Date:** 2026-12-15
- **Deciders:** vishnu72-dev
- **Supersedes:** None
- **Superseded by:** in part, [ADR-0127](0127-hosted-student-data-and-children.md) (the privacy section, which it extends with age and children rules; Proposed)
- **Parameters:** [C53](../parameters.md#c53), [C54](../parameters.md#c54)

## Context

Synapse runs locally by default, with no sign-in. Self-hosters protect their server with a private access key. We also run an official hosted server for clients that can't reach a local one ([ADR-0062](0062-local-by-default-hosted-option.md)). That server serves many people, so it needs to know which student is calling: each student gets their own map and learner record, and their own cost cap ([ADR-0063](0063-official-hosted-server-funding.md)). Claude and ChatGPT both connect to remote MCP servers using MCP authorization, which is OAuth 2.1: the student signs in once on a page the server controls, and the client then sends a token with each request.

The question is whose identity that sign-in uses: the student's Claude or ChatGPT account, or an account of our own.

## Decision

- **Sign-in is needed only for the official hosted server and the optional sync server.** The local default has none, and a self-hosted server uses a private access key ([ADR-0062](0062-local-by-default-hosted-option.md)).
- On those servers, students sign in through **OAuth, with our own model-agnostic account** (for example Google sign-in or an email link). We **don't** use their Claude or ChatGPT identity.
- Sign-in happens **once per AI account**. After that, the client keeps the session alive with refresh tokens ([C53](../parameters.md#c53), [C54](../parameters.md#c54)).
- **The same Synapse account works across every client that uses the hosted server**, such as claude.ai and ChatGPT, so one learner record follows the student ([ADR-0036](0036-target-platforms.md)).
- **We store an account ID and study data only, plus the email address when the student signs in by email link.** The email is kept so they can recover their account, and it is **deleted with the account**. Students can **export** their data and **delete** their account.
- **The company is the data controller** for this data, and publishes a short privacy policy ([ADR-0006](0006-per-student-data-only.md)).

**Known limit:** the client stores the sign-in per AI account. If several people share one Claude or ChatGPT account, they share one Synapse login and one learner record, and the server can't tell them apart.

*Not legal advice.*

## Alternatives considered

- **Use the student's Claude or ChatGPT identity:** no separate sign-in, but it ties the learner record to one provider, so switching from Claude to ChatGPT would start from scratch. We also found no documented way for either client to pass the end user's identity to a third-party MCP server. ChatGPT can prove the request comes from ChatGPT, but that identifies the client, not the student. (That neither client offers this is **unverified**; we may have missed it.)
- **A personal access key pasted into the connector settings:** fine for one person self-hosting ([ADR-0062](0062-local-by-default-hosted-option.md)), but for the official server it's fiddly for students, easy to leak, and ChatGPT's docs list only no-auth and OAuth.
- **No sign-in, an anonymous ID per device:** simplest, but no sync across devices or apps.

## Consequences

- We need an OAuth authorization server in front of the MCP server, or a hosted one. Per the MCP spec this means protected resource metadata, client registration (client ID metadata documents or dynamic registration) and PKCE. Which provider to use is still open.
- On the hosted server, the skeleton's fixed student ID and localhost-only host checks must be replaced (issue #12). The local server can keep them.
- That students rarely have to sign in again depends on how long Claude and ChatGPT keep refresh tokens. That is **unverified** and should be checked in testing.

## Sources

- MCP specification, Authorization (2025-11-25): https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization
- OAuth 2.1 (IETF draft): https://datatracker.ietf.org/doc/draft-ietf-oauth-v2-1/
- RFC 6749, The OAuth 2.0 Authorization Framework, §1.5 Refresh Token: https://datatracker.ietf.org/doc/html/rfc6749#section-1.5
- RFC 9728, OAuth 2.0 Protected Resource Metadata: https://datatracker.ietf.org/doc/html/rfc9728
- RFC 7591, OAuth 2.0 Dynamic Client Registration: https://datatracker.ietf.org/doc/html/rfc7591
- Claude connectors, authentication (OAuth per-user sign-in for remote MCP servers): https://claude.com/docs/connectors/building/authentication
- OpenAI Apps SDK, Authentication (OAuth 2.1 per the MCP spec; ChatGPT identifies itself as the client): https://developers.openai.com/apps-sdk/build/auth
- GDPR, Article 4(7) controller; Article 5(1)(c) data minimisation; Articles 13–14 privacy notice; Article 15 access; Article 17 erasure; Article 20 portability: https://eur-lex.europa.eu/eli/reg/2016/679/oj
- The shared-account limit: team judgement, from how clients store tokens per AI account.
