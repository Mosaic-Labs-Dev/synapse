# Synapse

An open-source AI tutor that prepares a student for a specific exam. It aims for the most exam-day marks per minute of study, and runs inside AI chat clients (Claude and ChatGPT) as an MCP app, with a standalone web app for development and playtesting.

The design lives in [docs/decisions/](docs/decisions/README.md), and every value it depends on is in [docs/parameters.md](docs/parameters.md). To contribute, read [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/SPRINT-HABITS.md](docs/SPRINT-HABITS.md).

## Layout

One shared core with two front ends ([ADR-0049](docs/decisions/0049-typescript-monorepo-shared-core.md)):

| Package | What it is |
| --- | --- |
| [`packages/core`](packages/core) | The learning logic as a plain library: the map, the learner record, the question queue, the tunables and the LLM interface. Knows nothing about any front end. |
| [`packages/web`](packages/web) | A minimal web app for development and playtesting. Uses your own OpenAI or Anthropic API key. |
| [`packages/mcp`](packages/mcp) | The MCP server and its MCP Apps widget, for Claude and ChatGPT. |

Inside core:

- `src/map/`, `src/learner/`, `src/queue/`: the data shapes, as [zod](https://zod.dev) schemas.
- `src/store/`: where student data is kept. `MemoryStore` for tests, `JsonFileStore` for local development.
- `src/tunables/` and [`tunables.yaml`](packages/core/tunables.yaml): every tunable value, keyed by its ID in the parameter register.
- `src/llm/`: the `LlmClient` interface, and `FakeLlm` for tests.
- `src/extraction/`, `src/model/`, `src/selector/`: the algorithms. Stubs for now, each linked to its issue.

## Getting started

You need Node 24 (`nvm use` reads `.nvmrc`). In WSL, keep the clone under `~/code/`, not `/mnt/c/`.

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

Both apps keep student data as JSON files in `.data/` inside the package folder (git-ignored). Set `SYNAPSE_DATA_DIR` to change it.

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
const tunables = (await loadTunables()).forStudent(data.learner.tunableOverrides);
tunables.number("B7"); // 0.9, unless this student has an override
tunables.get("C13"); // throws TunableNotSetError: still TBD in the register
```

A value of `null` means the register says TBD. To set one, change the file and the register row in the same PR.

## License

[MIT](LICENSE)
