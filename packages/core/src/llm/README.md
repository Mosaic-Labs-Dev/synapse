# JSON replies

Use [`completeJson`](json.ts) to request a value and validate it against the caller's schema ([ADR-0009](../../../../docs/decisions/0009-map-prerequisite-web.md)). The model can return plain JSON or wrap it in a triple-backtick block with an optional `json` label. A lecture quote may itself contain a fenced example. Its backticks are part of the [JSON string](https://www.rfc-editor.org/rfc/rfc8259#section-7) and must survive decoding.

When a reply uses a wrapper, only the first block supplies the answer. If the JSON is malformed or fails schema validation, the helper requests one correction. A second failure raises `LlmOutputError`. [The offline tests](../../test/json.test.ts) exercise this with [`FakeLlm`](fake-llm.ts).
