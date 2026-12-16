// The one way core reaches a language model.
//
// Core never knows which model or provider is behind this. The web app plugs
// in an API key (ADR-0016: the student's own key); the MCP app plugs in the
// student's own model in the chat (#8).

export interface LlmMessage {
  role: "user" | "assistant";
  content: string;
}

export interface LlmRequest {
  /** Instructions for the model. */
  system?: string;
  messages: LlmMessage[];
  /** Upper bound on the reply length, in tokens. */
  maxTokens?: number;
}

export interface LlmResponse {
  text: string;
}

export interface LlmClient {
  complete(request: LlmRequest): Promise<LlmResponse>;
  /** Optional, explicit consent only. Return JSON notes for each physical page. */
  readPdf?(bytes: Uint8Array, pageCount: number, withoutText: number[]): Promise<LlmResponse>;
}
