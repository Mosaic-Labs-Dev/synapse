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

/** Tokens the provider reported for one reply. */
export interface LlmUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface LlmResponse {
  text: string;
  /**
   * Tokens billed for this reply, when the provider reports them. The chat
   * model in the MCP app may not (ADR-0067), so this stays optional.
   */
  usage?: LlmUsage;
  /** The model that answered, when the client knows it. */
  model?: string;
}

export interface LlmClient {
  complete(request: LlmRequest): Promise<LlmResponse>;
}
