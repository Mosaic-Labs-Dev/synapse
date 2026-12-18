// Carries the window's page requests to the core process and back.
//
// The main process answers every vanilla://app/ request by posting it to the
// utility process that runs the shared web app (@vanilla/web), which answers
// with app.fetch. No network port is opened. Bodies travel whole: a streamed
// response arrives when it is complete.

export interface RequestMessage {
  type: "request";
  id: number;
  method: string;
  url: string;
  headers: [string, string][];
  body: ArrayBuffer | null;
}

export interface ResponseMessage {
  type: "response";
  id: number;
  status: number;
  headers: [string, string][];
  body: ArrayBuffer | null;
}

/** Statuses that must not carry a body (Fetch standard "null body status"). */
const NULL_BODY_STATUSES = new Set([101, 103, 204, 205, 304]);

export async function encodeRequest(id: number, request: Request): Promise<RequestMessage> {
  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  return {
    type: "request",
    id,
    method: request.method,
    url: request.url,
    headers: [...request.headers],
    body: hasBody ? await request.arrayBuffer() : null,
  };
}

export async function encodeResponse(id: number, response: Response): Promise<ResponseMessage> {
  return {
    type: "response",
    id,
    status: response.status,
    headers: [...response.headers],
    body: NULL_BODY_STATUSES.has(response.status) ? null : await response.arrayBuffer(),
  };
}

function isHeaderList(value: unknown): value is [string, string][] {
  return (
    Array.isArray(value) &&
    value.every(
      (pair) =>
        Array.isArray(pair) &&
        pair.length === 2 &&
        typeof pair[0] === "string" &&
        typeof pair[1] === "string",
    )
  );
}

function isBody(value: unknown): value is ArrayBuffer | null {
  return value === null || value instanceof ArrayBuffer;
}

export function isRequestMessage(value: unknown): value is RequestMessage {
  if (typeof value !== "object" || value === null) return false;
  const m = value as Record<string, unknown>;
  return (
    m.type === "request" &&
    Number.isSafeInteger(m.id) &&
    typeof m.method === "string" &&
    typeof m.url === "string" &&
    isHeaderList(m.headers) &&
    isBody(m.body)
  );
}

export function isResponseMessage(value: unknown): value is ResponseMessage {
  if (typeof value !== "object" || value === null) return false;
  const m = value as Record<string, unknown>;
  return (
    m.type === "response" &&
    Number.isSafeInteger(m.id) &&
    Number.isInteger(m.status) &&
    isHeaderList(m.headers) &&
    isBody(m.body)
  );
}

/**
 * Core-process side: answers one message with `fetch`. Returns null for
 * anything that isn't a request, and a 500 if the app throws.
 */
export async function serveMessage(
  fetch: (request: Request) => Response | Promise<Response>,
  data: unknown,
): Promise<ResponseMessage | null> {
  if (!isRequestMessage(data)) return null;
  let response: Response;
  try {
    const request = new Request(data.url, {
      method: data.method,
      headers: data.headers,
      ...(data.body === null ? {} : { body: data.body }),
    });
    response = await fetch(request);
  } catch {
    response = new Response("The app hit an error answering this page.", { status: 500 });
  }
  return encodeResponse(data.id, response);
}

/** Main-process side: sends requests to the core process and matches up its answers. */
export class CoreBridge {
  private nextId = 1;
  private readonly pending = new Map<number, (response: Response) => void>();
  private stopped: string | null = null;

  constructor(private readonly port: { postMessage(message: RequestMessage): void }) {}

  async fetch(request: Request): Promise<Response> {
    if (this.stopped !== null) return unavailable(this.stopped);
    const id = this.nextId++;
    const message = await encodeRequest(id, request);
    return new Promise<Response>((resolve) => {
      this.pending.set(id, resolve);
      try {
        this.port.postMessage(message);
      } catch {
        this.pending.delete(id);
        resolve(unavailable("the core process could not be reached"));
      }
    });
  }

  /** Feed every message from the core process here. */
  handleMessage(data: unknown): void {
    if (!isResponseMessage(data)) return;
    const resolve = this.pending.get(data.id);
    if (!resolve) return;
    this.pending.delete(data.id);
    resolve(
      new Response(NULL_BODY_STATUSES.has(data.status) ? null : data.body, {
        status: data.status,
        headers: data.headers,
      }),
    );
  }

  /** The core process has gone: answer everything waiting, and everything after, with an error page. */
  stop(reason: string): void {
    this.stopped = reason;
    for (const resolve of this.pending.values()) resolve(unavailable(reason));
    this.pending.clear();
  }
}

function unavailable(reason: string): Response {
  return new Response(`Vanilla's core stopped (${reason}). Restart the app to continue.`, {
    status: 503,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
