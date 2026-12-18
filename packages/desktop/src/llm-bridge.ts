// Carries model calls from the core process to the main process and back.
//
// The core process runs the shared study loop, which asks core's LlmClient to
// write and mark questions. It holds no key: its client (RemoteLlm) posts each
// request to the main process, which owns the key and the provider client
// (model-loop.ts) and posts the reply back. The key never leaves the main
// process and is never written to disk by this path.

import {
  UnsupportedInputError,
  type LlmClient,
  type LlmRequest,
  type LlmResponse,
} from "@vanilla/core";

export interface LlmRequestMessage {
  type: "llm-request";
  id: number;
  request: LlmRequest;
}

export type LlmReplyMessage =
  | { type: "llm-reply"; id: number; ok: true; response: LlmResponse }
  | { type: "llm-reply"; id: number; ok: false; unsupported: boolean; message: string };

/**
 * Shown for any failed call. The provider's own error text is never passed on,
 * so nothing from the request (or the key in its headers) can reach the core
 * process, its logs or the window.
 */
export const LLM_FAILED = "The model call failed.";

export function isLlmRequestMessage(value: unknown): value is LlmRequestMessage {
  if (typeof value !== "object" || value === null) return false;
  const m = value as Record<string, unknown>;
  const request = m.request as Record<string, unknown> | null;
  return (
    m.type === "llm-request" &&
    Number.isSafeInteger(m.id) &&
    typeof request === "object" &&
    request !== null &&
    Array.isArray(request.messages)
  );
}

export function isLlmReplyMessage(value: unknown): value is LlmReplyMessage {
  if (typeof value !== "object" || value === null) return false;
  const m = value as Record<string, unknown>;
  if (m.type !== "llm-reply" || !Number.isSafeInteger(m.id)) return false;
  if (m.ok === true) {
    const response = m.response as Record<string, unknown> | null;
    return typeof response === "object" && response !== null && typeof response.text === "string";
  }
  return m.ok === false && typeof m.unsupported === "boolean" && typeof m.message === "string";
}

/** Main-process side: answers one message with `llm`. Null for anything that isn't a model request. */
export async function serveLlmMessage(
  llm: LlmClient,
  data: unknown,
): Promise<LlmReplyMessage | null> {
  if (!isLlmRequestMessage(data)) return null;
  try {
    const response = await llm.complete(data.request);
    return { type: "llm-reply", id: data.id, ok: true, response };
  } catch (error) {
    const unsupported = error instanceof UnsupportedInputError;
    return {
      type: "llm-reply",
      id: data.id,
      ok: false,
      unsupported,
      message: unsupported ? "The model did not accept this input." : LLM_FAILED,
    };
  }
}

/** Core-process side: an LlmClient whose calls the main process makes. */
export class RemoteLlm implements LlmClient {
  private nextId = 1;
  private readonly pending = new Map<
    number,
    { resolve: (response: LlmResponse) => void; reject: (error: Error) => void }
  >();

  constructor(
    private readonly port: { postMessage(message: LlmRequestMessage): void },
    /** The provider clients send images (#721), so the remote client says so too. */
    readonly supportsImages = true,
  ) {}

  complete(request: LlmRequest): Promise<LlmResponse> {
    const id = this.nextId++;
    return new Promise<LlmResponse>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      try {
        this.port.postMessage({ type: "llm-request", id, request });
      } catch {
        this.pending.delete(id);
        reject(new Error(LLM_FAILED));
      }
    });
  }

  /** Feed every message from the main process here. */
  handleMessage(data: unknown): void {
    if (!isLlmReplyMessage(data)) return;
    const waiting = this.pending.get(data.id);
    if (!waiting) return;
    this.pending.delete(data.id);
    if (data.ok) waiting.resolve(data.response);
    else
      waiting.reject(
        data.unsupported ? new UnsupportedInputError(data.message) : new Error(data.message),
      );
  }
}
