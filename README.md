# Vanilla

Vanilla is an open-source AI tutor for exam preparation. Its goal is to help you decide what to practise next by estimating how many exam marks you could gain per minute of study.

> **In development.** You can [preview the web app without an API key](#run-the-web-app). The [study screens](docs/design/study-screens.md) and [automatic question selection from saved progress](packages/core/src/selector/select.ts) are still in progress.

## How it works

You can try three parts of Vanilla separately.

- **Build a course map.** The local web app uses your configured model to identify testable items and their prerequisites in lecture notes, syllabuses and past papers.
- **Practise in chat.** The [MCP server](#run-the-mcp-server) lets a chat client ask questions, record answers and save notes about your progress.
- **Compare study strategies.** The [simulator](packages/sim/README.md) tests how different rules choose questions for simulated students. It accounts for study time, prior answers and forgetting. Its results cannot establish how much a real student will learn.

See the [design decisions](docs/decisions/README.md), [parameter register](docs/parameters.md) and [screen mockups](docs/design/README.md).

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) to get started, and look for issues labelled [`good first issue`](https://github.com/Mosaic-Labs-Dev/vanilla/issues?q=is%3Aopen+is%3Aissue+label%3A%22good+first+issue%22). To challenge a design decision, open a **Decision review** issue.

## Layout

One shared core with two front ends ([ADR-0049](docs/decisions/0049-typescript-monorepo-shared-core.md)):

| Package | What it is |
| --- | --- |
| [`packages/core`](packages/core) | The learning logic as a plain library: the map, the learner record, the question queue, the tunables and the LLM interface. Knows nothing about any front end. |
| [`packages/ui`](packages/ui) | Shared presentation components. The web page and the MCP status tool use the same text summary ([ADR-0064](docs/decisions/0064-share-everything-thin-platform-adapters.md), [proposed ADR-0078](docs/decisions/0078-shared-status-summary.md)). |
| [`packages/web`](packages/web) | A local development app with a status page, design preview and course upload. |
| [`packages/mcp`](packages/mcp) | Text-based tools for chat clients such as Claude and ChatGPT. The [MCP Apps widget](https://github.com/Mosaic-Labs-Dev/vanilla/issues/129) is planned. |
| [`packages/sim`](packages/sim) | Compares question selection rules on the same simulated learners. |

The core library includes the following modules.

- `src/map/`, `src/learner/`, `src/queue/`: the data shapes, as [zod](https://zod.dev) schemas.
- `src/store/`: where student data is kept. `MemoryStore` for tests, `JsonFileStore` for local development.
- `src/tunables/` and [`tunables.yaml`](packages/core/tunables.yaml): every tunable value, keyed by its ID in the parameter register.
- `src/llm/`: the `LlmClient` interface and `FakeLlm` for tests. [`completeJson`](packages/core/src/llm/json.ts) rejects repeated keys within a JSON object before schema validation, even when the spellings differ only by JSON escapes. It asks for one correction and raises `LlmOutputError` if the reply still fails validation.
- `src/extraction/`, `src/model/`, `src/selector/`: course extraction, ability and memory models, and scoring for question selection.

## Getting started

Use Node 24 (`nvm use` reads [`.nvmrc`](.nvmrc)). On Windows, see the [local setup notes](CONTRIBUTING.md#local-setup-notes).

### Run the web app

From the repository root, install dependencies and start the local server.

```bash
npm ci
npm run dev:web
```

Open the [status page](http://localhost:3000) or [design preview](http://localhost:3000/design). Both work without an API key.

To try course upload, create `.env` from [`.env.example`](.env.example) if you don't already have one. Set `OPENAI_API_KEY` for the default provider or set both `VANILLA_LLM_PROVIDER=anthropic` and `ANTHROPIC_API_KEY`. Use `VANILLA_MODEL` to override the provider's default model. Restart the server after changing `.env`.

Under **Add course material**, choose text-based PDFs or UTF-8 `.txt` files. Your model provider receives the filenames and text. Calls may incur charges. The first run may need to download a local embedding model. Review the [upload guide](packages/web/UPLOAD.md) before choosing a folder. To check your configuration separately, `npm run smoke:llm` sends one small request.

### Run the MCP server

```bash
npm run dev:mcp             # HTTP at http://localhost:3001/mcp
npm run dev:mcp -- --stdio  # stdio, for a local desktop client
```

The MCP server identifies itself as `vanilla`. After upgrading, reconnect the client to discover the renamed `vanilla_status` tool and `vanilla://ui/tokens.css` resource. Update any saved tool and resource references.

For a local desktop client, use the stdio command above. Keep the development HTTP server private. To try its tools locally, use the [MCP Inspector](https://github.com/modelcontextprotocol/inspector): `npx @modelcontextprotocol/inspector` and connect to `http://localhost:3001/mcp`.

### Existing installations

The root package is `vanilla` and all five private workspaces use `@vanilla/*`. Run `npm ci` at the repository root after upgrading and update custom imports.

Keep your existing configuration when upgrading. The [compatibility tests](packages/core/test/compatibility.test.ts) list the exact earlier names and database filename. To migrate a setting, copy its value to the corresponding key in [the example configuration](.env.example). Preserve any custom paths before starting either app.

- `VANILLA_DATA_DIR` selects the JSON store. By default this is `.data/` inside the package folder. `VANILLA_DB_PATH` selects the MCP server's SQLite file. A blank path, including whitespace only, falls back to the earlier setting. A nonblank path takes priority.
- With no explicit database path, MCP opens `vanilla.db` in the data directory. If only the previous default file exists, it opens that file in place. No files are renamed or copied.
- Check the database path printed to standard error on startup. If both default files exist, MCP warns and selects `vanilla.db`. Before studying, stop the server, set `VANILLA_DB_PATH` to the absolute path of the file with your history and restart. Keep both files. Omit local paths from shared logs.
- `VANILLA_LLM_PROVIDER` and `VANILLA_MODEL` use the previous values only when the corresponding new keys are absent. An empty model selects the provider default.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run check` | Everything CI runs |
| `npm run lint` | ESLint and Prettier check |
| `npm run format` | Fix formatting |
| `npm run typecheck` | Type-check the packages and tests |
| `npm test` | Run all tests once (`npm run test:watch` to keep watching) |
| `npm run build` | Compile every package to `dist/` |

## Tunables

Every value the design depends on is in [`packages/core/tunables.yaml`](packages/core/tunables.yaml), keyed by its ID in [docs/parameters.md](docs/parameters.md) ([ADR-0047](docs/decisions/0047-tunables-file-and-mcp-tool.md)). Read them through `Tunables`, never hard-code them:

```ts
import { loadTunables } from "@vanilla/core";

const tunables = await loadTunables(); // No student overrides
console.log(tunables.sourceOf("C13")); // "default"
console.log(tunables.get("C13")); // 1.0 (proposed, unverified baseline)
console.log(tunables.sourceOf("C17")); // "unset"
tunables.get("C17"); // throws TunableNotSetError
```

A value of `null` means the register says TBD. To set one, change the file and the register row in the same PR.

## License

[MIT](LICENSE)
