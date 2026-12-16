# Vanilla

An open-source AI tutor that prepares a student for a specific exam. It aims for the most exam-day marks per minute of study, and runs inside AI chat clients (Claude and ChatGPT) as an MCP app, with a standalone web app for development and playtesting.

> **Status: early development.** The project skeleton is in place, but the core algorithms (building the map, choosing questions, tracking what the student knows) are still being built. It isn't ready for studying with yet.

## How it works

1. **The student uploads their course files:** lecture notes, problem sheets, past papers and the syllabus.
2. **Vanilla builds a map** of the small, testable items in the course and how they depend on each other, and estimates how many marks each item is worth in the exam.
3. **It picks the next question** that is expected to gain the most marks for the time it takes, given what the student already knows and what they are likely to forget before the exam.
4. **Each answer updates its estimate** of what the student knows, and the next question is chosen from there.

LLM work runs on the student's own model or API key. Each student's data is used only for that student.

The reasoning behind every design choice is in [docs/decisions/](docs/decisions/README.md), and every value it depends on is in [docs/parameters.md](docs/parameters.md). Screen mockups and format notes are in [docs/design/](docs/design/README.md).

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) to get started, and look for issues labelled [`good first issue`](https://github.com/Mosaic-Labs-Dev/vanilla/issues?q=is%3Aopen+is%3Aissue+label%3A%22good+first+issue%22). To challenge a design decision, open a **Decision review** issue.

## Layout

One shared core with two front ends ([ADR-0049](docs/decisions/0049-typescript-monorepo-shared-core.md)):

| Package | What it is |
| --- | --- |
| [`packages/core`](packages/core) | The learning logic as a plain library: the map, the learner record, the question queue, the tunables and the LLM interface. Knows nothing about any front end. |
| [`packages/ui`](packages/ui) | Shared presentation components. The web page and the MCP status tool use the same text summary ([ADR-0064](docs/decisions/0064-share-everything-thin-platform-adapters.md), [proposed ADR-0078](docs/decisions/0078-shared-status-summary.md)). |
| [`packages/web`](packages/web) | A minimal web app for development and playtesting. Uses your own OpenAI or Anthropic API key. |
| [`packages/mcp`](packages/mcp) | The MCP server and its MCP Apps widget, for Claude and ChatGPT. |

Inside core:

- `src/map/`, `src/learner/`, `src/queue/`: the data shapes, as [zod](https://zod.dev) schemas.
- `src/store/`: where student data is kept. `MemoryStore` for tests, `JsonFileStore` for local development.
- `src/tunables/` and [`tunables.yaml`](packages/core/tunables.yaml): every tunable value, keyed by its ID in the parameter register.
- `src/llm/`: the `LlmClient` interface and `FakeLlm` for tests. [`completeJson`](packages/core/src/llm/json.ts) rejects repeated keys within a JSON object before schema validation, even when the spellings differ only by JSON escapes. It asks for one correction and raises `LlmOutputError` if the reply still fails validation.
- `src/extraction/`, `src/model/`, `src/selector/`: the algorithms. Stubs for now, each linked to its issue.

## Getting started

You need Node 24 (`nvm use` reads `.nvmrc`). On Windows, see the [local setup notes](CONTRIBUTING.md#local-setup-notes).

```bash
npm install
cp .env.example .env   # then add your OPENAI_API_KEY (or ANTHROPIC_API_KEY) for the web app
npm run check          # lint, typecheck, test and build
```

### Run the web app

```bash
npm run dev:web
```

Open the [development page](http://localhost:3000) for server status and course upload. Visit the [design preview](http://localhost:3000/design) for the paper texture, ink colours and type. Both pages work without a key. Uploading a course requires a configured model. The [study screens](docs/design/study-screens.md) are design drafts.

The web app talks to OpenAI by default. Set `VANILLA_LLM_PROVIDER=anthropic` to use Anthropic instead, and `VANILLA_MODEL` to pick a model. To check your key and model work, run `npm run smoke:llm`. It sends one tiny request and prints the reply, never the key.

### Run the MCP server

```bash
npm run dev:mcp             # HTTP at http://localhost:3001/mcp
npm run dev:mcp -- --stdio  # stdio, for a local desktop client
```

The MCP server identifies itself as `vanilla`. After upgrading, reconnect the client to discover the renamed `vanilla_status` tool and `vanilla://ui/tokens.css` resource. Update any saved tool and resource references.

To try it in a chat client, expose the HTTP server through a tunnel and add it as a custom connector. For a quick look without a client, use the [MCP Inspector](https://github.com/modelcontextprotocol/inspector): `npx @modelcontextprotocol/inspector` and connect to `http://localhost:3001/mcp`.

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
