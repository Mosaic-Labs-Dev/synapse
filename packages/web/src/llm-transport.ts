// How a provider client reaches the network. The desktop app passes a fetch
// that only reaches the chosen provider (#127); the web app uses the default.

export interface LlmTransport {
  /** Replaces the SDK's fetch for every request the client makes. */
  fetch?: typeof fetch;
}
