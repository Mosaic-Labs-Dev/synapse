# JSON replies

Use [`completeJson`](json.ts) to request a value and validate it against the caller's schema ([ADR-0009](../../../../docs/decisions/0009-map-prerequisite-web.md)). The model can return plain JSON or wrap it in a triple-backtick block with an optional `json` label. A lecture quote may itself contain a fenced example. Its backticks are part of the [JSON string](https://www.rfc-editor.org/rfc/rfc8259#section-7) and must survive decoding.

When a reply uses a wrapper, only the first block supplies the answer. An inch mark in prose such as `The pipe is 5" wide.` cannot hide that block. If the first fence is inside an unfinished JSON object, array or string, the parser checks the entire reply as JSON. This prevents a broken quote from turning an embedded example into the answer.

If the JSON is malformed or fails schema validation, the helper requests one correction. A second failure raises `LlmOutputError`. [The offline tests](../../test/json.test.ts) exercise this with [`FakeLlm`](fake-llm.ts).
