// Who may call the HTTP server, and as which student (#12, ADR-0126).
//
// Over HTTP every request needs a private access key (ADR-0062, ADR-0068),
// sent as `Authorization: Bearer <key>`. The key identifies the student. The
// Host and Origin checks block DNS rebinding, as the MCP transport spec
// requires. The stdio server is local and needs none of this.

import type { IncomingMessage, ServerResponse } from "node:http";
import { hostHeaderValidation, originValidation } from "@modelcontextprotocol/node";
import type { McpServer } from "@modelcontextprotocol/server";
import type { AccessKeys } from "@synapse/core";
import { createServer, type Deps } from "./server.js";

const LOCALHOST = ["localhost", "127.0.0.1", "[::1]"];

export interface HttpAccessConfig {
  /** Hostnames the server answers to. */
  allowedHosts: string[];
  /** Hostnames a browser Origin header may carry. Requests with no Origin pass. */
  allowedOrigins: string[];
  /** Interface to listen on. Loopback unless the self-hoster says otherwise. */
  bindHost: string;
}

function list(value: string | undefined): string[] | undefined {
  // URL hostnames are lower case, and the SDK compares them exactly.
  const names = value
    ?.split(",")
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean);
  return names?.length ? names : undefined;
}

/**
 * Reads SYNAPSE_ALLOWED_HOSTS, SYNAPSE_ALLOWED_ORIGINS (both comma-separated
 * hostnames) and SYNAPSE_BIND_HOST. Defaults keep the server on localhost.
 */
export function httpAccessConfig(env: NodeJS.ProcessEnv = process.env): HttpAccessConfig {
  const allowedHosts = list(env.SYNAPSE_ALLOWED_HOSTS) ?? LOCALHOST;
  return {
    allowedHosts,
    allowedOrigins: list(env.SYNAPSE_ALLOWED_ORIGINS) ?? allowedHosts,
    bindHost: env.SYNAPSE_BIND_HOST?.trim() || "127.0.0.1",
  };
}

/** The bearer token from the Authorization header, if there is exactly one. */
export function bearerKey(req: Pick<IncomingMessage, "headers">): string | undefined {
  const header = req.headers.authorization;
  const match = typeof header === "string" ? /^Bearer\s+(\S+)\s*$/i.exec(header) : null;
  return match?.[1];
}

type Guard = (req: IncomingMessage, res: ServerResponse) => boolean;

/**
 * Returns a guard that checks Host, Origin and the access key, in that order.
 * On success it sets `req.auth` so the MCP handler sees the student's ID as
 * `authInfo.clientId`. The key itself is never kept on the request or logged.
 */
export function httpAccessGuard(config: HttpAccessConfig, keys: AccessKeys): Guard {
  const checkHost = hostHeaderValidation(config.allowedHosts);
  const checkOrigin = originValidation(config.allowedOrigins);
  return (req, res) => {
    if (!checkHost(req, res) || !checkOrigin(req, res)) return false;
    const key = bearerKey(req);
    const learnerId = key ? keys.learnerFor(key) : undefined;
    if (!learnerId) {
      res
        .writeHead(401, { "content-type": "text/plain", "www-authenticate": "Bearer" })
        .end("A valid access key is required.");
      return false;
    }
    (req as IncomingMessage & { auth?: unknown }).auth = {
      token: "",
      clientId: learnerId,
      scopes: [],
    };
    return true;
  };
}

/**
 * The MCP server factory for HTTP: one server per request, for the student the
 * guard identified. It throws rather than fall back to the local stdio
 * student if `authInfo.clientId` is ever missing, so a wiring fault fails
 * closed.
 */
export function httpServerFactory(
  deps: Deps,
): (ctx: { authInfo?: { clientId?: string } }) => McpServer {
  return ({ authInfo }) => {
    const learnerId = authInfo?.clientId;
    if (!learnerId)
      throw new Error("No student for this HTTP request: the access guard must run first.");
    return createServer(deps, learnerId);
  };
}
