# JSON replies

Use [`completeJson`](json.ts) to request a value and validate it against the caller's schema ([ADR-0009](../../../../docs/decisions/0009-map-prerequisite-web.md)). The model can return plain JSON or wrap it in a triple-backtick block with an optional `json` label. A lecture quote may itself contain a fenced example. Its backticks are part of the [JSON string](https://www.rfc-editor.org/rfc/rfc8259#section-7) and must survive decoding.

When a reply uses a wrapper, only the first block supplies the answer. An inch mark in prose such as `The pipe is 5" wide.` cannot hide that block.

If a reply begins like a JSON object, array or string and that value appears unfinished at the first fence, the parser checks the entire reply as JSON. This prevents a broken quote from turning an embedded example into the answer. An ambiguous heading such as `[5" diameter]` can therefore trigger a retry. Prefer a plain-text introduction or a simple label such as `[Result]`.

If the JSON is malformed or fails schema validation, the helper requests one correction. A second failure raises `LlmOutputError`. [The offline tests](../../test/json.test.ts) exercise this with [`FakeLlm`](fake-llm.ts).

# Images

A message can carry images in `LlmMessage.images`, each a base64 string with its media type. Only send them to a client whose `supportsImages` is `true`; a client that leaves it unset is text-only. A client whose model or provider refuses an image throws `UnsupportedInputError`. `FakeLlm` records images with each request and, unless created with `{ supportsImages: true }`, refuses them as a text-only model would. [Photo marking](../marking/photo.md) is the first use.
