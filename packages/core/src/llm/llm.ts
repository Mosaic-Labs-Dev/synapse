// The one way core reaches a language model.
//
// Core never knows which model or provider is behind this. The web app plugs
// in an API key (ADR-0016: the student's own key); the MCP app plugs in the
// student's own model in the chat (#8).

/** Image formats a message can carry. */
export const LLM_IMAGE_MEDIA_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
] as const;
export type LlmImageMediaType = (typeof LLM_IMAGE_MEDIA_TYPES)[number];

/** One image sent alongside a message's text, such as a photo of handwritten working. */
export interface LlmImage {
  mediaType: LlmImageMediaType;
  /** The image bytes, base64-encoded, without a `data:` URL prefix. */
  data: string;
}

export interface LlmMessage {
  role: "user" | "assistant";
  content: string;
  /**
   * Images that go with this message's text. Only send them to a client whose
   * `supportsImages` is true: other clients may drop them or fail.
   */
  images?: readonly LlmImage[];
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
  /**
   * True when the client passes `LlmMessage.images` to a model that can read
   * them. Absent means no: callers must not rely on image input.
   */
  readonly supportsImages?: boolean;
}

/**
 * Thrown by a client when the model or provider refuses input it cannot take,
 * such as an image sent to a text-only model.
 */
export class UnsupportedInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsupportedInputError";
  }
}
