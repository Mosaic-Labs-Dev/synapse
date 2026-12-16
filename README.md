# Vanilla

An open-source AI tutor that prepares a student for a specific exam. It aims for the most exam-day marks per minute of study, and runs inside AI chat clients (Claude and ChatGPT) as an MCP app, with a standalone web app for development and playtesting.

> **Status: early development.** The project skeleton is in place, but the core algorithms (building the map, choosing questions, tracking what the student knows) are still being built. It isn't ready for studying with yet.

> The project was previously called Synapse. Package names (`@synapse/*`) and environment variables (`SYNAPSE_*`) keep the old name until they are renamed in code.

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

Open http://localhost:3000. It restarts when you change a file. Without an API key it still runs, without LLM features.

The web app talks to OpenAI by default. Set `SYNAPSE_LLM_PROVIDER=anthropic` to use Anthropic instead, and `SYNAPSE_MODEL` to pick a model. To check your key and model work, run `npm run smoke:llm`. It sends one tiny request and prints the reply, never the key.

### Run the MCP server

```bash
npm run dev:mcp             # HTTP at http://localhost:3001/mcp
npm run dev:mcp -- --stdio  # stdio, for a local desktop client
```

To try it in a chat client, expose the HTTP server through a tunnel and add it as a custom connector. For a quick look without a client, use the [MCP Inspector](https://github.com/modelcontextprotocol/inspector): `npx @modelcontextprotocol/inspector` and connect to `http://localhost:3001/mcp`.

### Local study data

The web and MCP status handlers load the learner model from [SQLite](docs/decisions/0069-sqlite-store-portable-to-postgres.md) and report counts. MCP also stores chat questions, answers and notes. The shared core can save marked attempts. The [MCP study tools](https://github.com/Mosaic-Labs-Dev/vanilla/issues/142) and [web study page](https://github.com/Mosaic-Labs-Dev/vanilla/issues/143) still need to connect that step.

Each app defaults to `.data/synapse.db` in its package folder. Set `SYNAPSE_DATA_DIR` to change the folder or `SYNAPSE_DB_PATH` to choose a file. Use a single database only for the same learner. Run one app at a time against that file while [concurrent access](https://github.com/Mosaic-Labs-Dev/vanilla/issues/254) is unresolved.

If a database already contains multiple learners, startup stops before choosing anyone. Keep the original file and its companion files intact. Set `SYNAPSE_DB_PATH` to a verified single-learner database and restart. If no such copy exists, preserve the original for ownership review. A new path starts a separate history.

Keep existing JSON files. Status reads their map and queue. The [current web upload](https://github.com/Mosaic-Labs-Dev/vanilla/blob/0afa7902/packages/core/src/store/initial-course.ts) also creates JSON files. If a file contains prior learner data, that data needs [explicit import](https://github.com/Mosaic-Labs-Dev/vanilla/issues/149). A new SQLite learner starts empty.

The [SQLite map store](https://github.com/Mosaic-Labs-Dev/vanilla/blob/0afa7902/packages/core/src/db/course-map.md) is available in core. This status path still reads JSON, so an empty status does not establish that SQLite has no course. [Upload](https://github.com/Mosaic-Labs-Dev/vanilla/issues/417) and [selection](https://github.com/Mosaic-Labs-Dev/vanilla/issues/61) still need to connect to the store. When both apps use the same database, `dev.json` and `local.json` can describe different skills under the same item ID for one learner. Preserve both files and verify ownership before using those maps together. See [the proposed transition](docs/decisions/0082-local-learner-record.md).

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
import { loadTunables } from "@synapse/core";

const tunables = await loadTunables(); // No student overrides
console.log(tunables.sourceOf("C13")); // "default"
console.log(tunables.get("C13")); // 1.0 (proposed, unverified baseline)
console.log(tunables.sourceOf("C17")); // "unset"
tunables.get("C17"); // throws TunableNotSetError
```

A value of `null` means the register says TBD. To set one, change the file and the register row in the same PR.

## License

[MIT](LICENSE)
