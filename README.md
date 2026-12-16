# Vanilla

Vanilla is an open-source exam tutor. Bring your lecture notes, supervisions, mark schemes, syllabus and past papers. The desktop and browser apps turn them into short lessons and practice questions, then use your answers to choose what to study next. A separate MCP server offers tools for chat clients.

**Local trial.** The [goal](docs/decisions/0003-objective-exam-marks-per-minute.md) is to gain as many exam marks as possible per minute of study. The [current study order](docs/decisions/0139-guided-continuity.md) is experimental. Its effect on exam results is unknown. Check generated explanations, diagrams and marks against your course materials.

## Try it on Windows

1. Install [Node.js](https://nodejs.org/) 24 or newer with npm. Choose **Extract All** on the application ZIP. Keep your course ZIP separate.
2. To [study your own course](packages/web/COURSE.md#use-your-own-course), put a private `.env` beside `package.json` with `OPENAI_API_KEY` set, or set both `SYNAPSE_LLM_PROVIDER=anthropic` and `ANTHROPIC_API_KEY`. Your provider receives course material and study data.
3. Open **[Vanilla Desktop.cmd](scripts/desktop/README.md)** for a separate window or **Vanilla Study.cmd** for a browser. Press **Y** to install packages on first use and keep the console open. The desktop trial is unsigned and still needs native Windows testing.

For a [scripted demo](packages/web/COURSE.md#try-the-demo) without an API key, open **Vanilla Demo.cmd** after step 1.

**Already studying?** New desktop courses live in your OS profile. Browser study and older copies normally use `packages/web/.data`. Before replacing an application folder or switching launchers, close both apps and [back up your course and progress](scripts/desktop/README.md#make-an-offline-backup) with **Vanilla Backup.cmd**. Keep the original folder until you [confirm the transfer](scripts/desktop/README.md#replacing-the-app-or-using-both-launchers).

## How it works

1. Vanilla builds a map of testable ideas and their prerequisites from your files.
2. The tutor usually explains a new idea before asking you to try it. You can request a different example or change topic.
3. Graded answers guide the next choice. A miss can lead to another explanation. Some facts and formulas also return for spaced recall.
4. Vanilla saves your progress locally, including an open lesson or unanswered question. Each learner's history informs only that learner's study.

See the [design decisions](docs/decisions/README.md), [parameter register](docs/parameters.md) and [screen designs](docs/design/README.md).

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) to get started, and look for issues labelled [`good first issue`](https://github.com/Mosaic-Labs-Dev/vanilla/issues?q=is%3Aopen+is%3Aissue+label%3A%22good+first+issue%22). To challenge a design decision, open a **Decision review** issue.

## Layout

The apps share the [same core](docs/decisions/0064-share-everything-thin-platform-adapters.md).

| Package | What it is |
| --- | --- |
| [`packages/core`](packages/core) | The course map, learner model, guided practice, storage, tunables and model interface. |
| [`packages/ui`](packages/ui) | Shared presentation components. The web page and the MCP status tool use the same text summary ([ADR-0064](docs/decisions/0064-share-everything-thin-platform-adapters.md), [proposed ADR-0078](docs/decisions/0078-shared-status-summary.md)). |
| [`packages/web`](packages/web) | The local study service, browser app and extraction tools. |
| [`scripts/desktop`](scripts/desktop) | The Electron launcher and offline backup tool. |
| [`packages/mcp`](packages/mcp) | The MCP server and its MCP Apps widget, for Claude and ChatGPT. |

### Inside core

- `src/map/`, `src/learner/` and `src/queue/` define [Zod](https://zod.dev) schemas.
- `src/store/` handles course files and in-memory tests. `src/db/` handles SQLite records and migrations.
- `src/tunables/` reads [`tunables.yaml`](packages/core/tunables.yaml) by parameter ID.
- `src/llm/` defines `LlmClient` and `FakeLlm` for tests. [`completeJson`](packages/core/src/llm/json.ts) rejects repeated keys within a JSON object before schema validation, even when the spellings differ only by JSON escapes. It asks for one correction and raises `LlmOutputError` if the reply still fails validation.
- `src/extraction/` builds the course map. `src/model/` estimates ability and retention. [Guided practice](packages/core/src/guided.ts) uses its own [study order](packages/core/src/guided-order.ts). The exam selector lives in `src/selector/`.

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

Use stdio with a local desktop client. To inspect the HTTP server locally, run `npx @modelcontextprotocol/inspector` and connect the [MCP Inspector](https://github.com/modelcontextprotocol/inspector) to `http://localhost:3001/mcp`.

MCP defaults to `packages/mcp/.data`. Keep its records separate from guided study. Both development servers read `SYNAPSE_DATA_DIR` and `SYNAPSE_DB_PATH`. Relative paths resolve inside each package. Check [desktop and browser storage](scripts/desktop/README.md#where-data-goes) before setting an absolute path in the shared `.env`.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run check` | Everything CI runs |
| `npm run lint` | ESLint and Prettier check |
| `npm run format` | Fix formatting |
| `npm run typecheck` | Type-check the packages and tests |
| `npm test` | Run the package tests once (`npm run test:watch` to keep watching) |
| `node --test scripts/desktop/test/*.test.mjs` | Check desktop storage and offline backup with temporary files |
| `npm run build` | Compile every package to `dist/` |

## Tunables

[`packages/core/tunables.yaml`](packages/core/tunables.yaml) uses IDs from [docs/parameters.md](docs/parameters.md) ([ADR-0047](docs/decisions/0047-tunables-file-and-mcp-tool.md)). Read these values through `Tunables`.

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
