/* global process, performance, setTimeout, URL, console */
// Measures SQLite lock waits between two local processes (#260, C70).
// Generated rows only. Usage:
//   node scripts/research/sqlite-contention.mjs [out.json] [--quick]
// Each scenario forks this file as a child with a role argument.
import { fork } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir, cpus, platform, release } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";

const SQLITE_BUSY = 5;
const sleeper = new Int32Array(new SharedArrayBuffer(4));
const sleep = (ms) => Atomics.wait(sleeper, 0, 0, ms);
const now = () => performance.now();
// Fixed-seed generator so a run can be repeated.
function rng(seed) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}

function open(path, timeoutMs) {
  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode = WAL");
  db.exec(`PRAGMA busy_timeout = ${timeoutMs}`);
  return db;
}
function setup(path, rows) {
  const db = open(path, 0);
  db.exec("CREATE TABLE notes (id TEXT PRIMARY KEY, body TEXT NOT NULL, at TEXT NOT NULL) STRICT");
  const insert = db.prepare("INSERT INTO notes VALUES (?, ?, ?)");
  db.exec("BEGIN");
  for (let i = 0; i < rows; i++) insert.run(`seed-${i}`, "x".repeat(200), new Date().toISOString());
  db.exec("COMMIT");
  db.close();
}
const busy = (e) => ((e?.errcode ?? -1) & 0xff) === SQLITE_BUSY;

// ---- child roles ----
async function child(role, args) {
  const send = (m) => process.send(m);
  const go = () => once(process, "message");
  if (role === "holder") {
    // Repeatedly hold the write lock for holdMs, then release for gapMs.
    const { path, holdMs, gapMs } = args;
    const db = open(path, 60000);
    const insert = db.prepare("INSERT INTO notes VALUES (?, ?, ?)");
    send("ready");
    await go();
    let i = 0;
    process.on("message", () => process.exit(0));
    for (;;) {
      db.exec("BEGIN IMMEDIATE");
      insert.run(`h-${process.pid}-${i++}`, "held", new Date().toISOString());
      sleep(holdMs);
      db.exec("COMMIT");
      await new Promise((r) => setTimeout(r, gapMs));
    }
  }
  if (role === "writer") {
    // Single-row autocommit writes at random moments; each write's time is
    // also how long the calling thread is blocked.
    const { path, timeoutMs, trials, spreadMs, seed } = args;
    const db = open(path, timeoutMs);
    const insert = db.prepare("INSERT INTO notes VALUES (?, ?, ?)");
    const r = rng(seed);
    send("ready");
    await go();
    const out = [];
    for (let i = 0; i < trials; i++) {
      await new Promise((res) => setTimeout(res, r() * spreadMs));
      const t = now();
      try {
        insert.run(`w-${seed}-${i}`, "write", new Date().toISOString());
        out.push({ ok: true, ms: now() - t });
      } catch (e) {
        if (!busy(e)) throw e;
        out.push({ ok: false, ms: now() - t });
      }
    }
    send({ out });
    db.close();
    return;
  }
  if (role === "upgrader") {
    // Read, then write in the same transaction, as an application lookup then insert.
    const { path, timeoutMs, trials, immediate, seed } = args;
    const db = open(path, timeoutMs);
    const count = db.prepare("SELECT count(*) AS n FROM notes");
    const insert = db.prepare("INSERT INTO notes VALUES (?, ?, ?)");
    const r = rng(seed);
    send("ready");
    await go();
    const out = [];
    for (let i = 0; i < trials; i++) {
      const t = now();
      try {
        db.exec(immediate ? "BEGIN IMMEDIATE" : "BEGIN");
        count.get();
        sleep(1 + Math.floor(r() * 5));
        insert.run(`u-${seed}-${i}`, "upgrade", new Date().toISOString());
        db.exec("COMMIT");
        out.push({ ok: true, ms: now() - t });
      } catch (e) {
        if (db.isTransaction) db.exec("ROLLBACK");
        if (!busy(e)) throw e;
        out.push({ ok: false, ms: now() - t, code: e.errcode });
      }
    }
    send({ out });
    db.close();
    return;
  }
  if (role === "opener") {
    // Open and migrate with the store's own code, as two app starts would.
    const { path, distIndex } = args;
    const { openDatabase } = await import(distIndex);
    send("ready");
    await go();
    const t = now();
    try {
      openDatabase(path).close();
      send({ ok: true, ms: now() - t });
    } catch (e) {
      send({ ok: false, ms: now() - t, message: String(e?.message ?? e) });
    }
    return;
  }
}

function spawn(role, args) {
  const c = fork(new URL(import.meta.url), ["--role", role, JSON.stringify(args)], {
    stdio: ["ignore", "inherit", "inherit", "ipc"],
    execArgv: ["--no-warnings"],
  });
  return c;
}
const nextMessage = (c) => once(c, "message").then(([m]) => m);

function summary(samples) {
  const ok = samples
    .filter((s) => s.ok)
    .map((s) => s.ms)
    .sort((a, b) => a - b);
  const all = samples.map((s) => s.ms).sort((a, b) => a - b);
  const q = (xs, p) => (xs.length ? xs[Math.min(xs.length - 1, Math.floor(p * xs.length))] : null);
  const r = (x) => (x === null ? null : Math.round(x * 10) / 10);
  return {
    n: samples.length,
    failed: samples.length - ok.length,
    p50: r(q(all, 0.5)),
    p95: r(q(all, 0.95)),
    max: r(all.at(-1) ?? null),
  };
}

async function holdVsWait(dir, holdMs, timeoutMs, trials, seed) {
  const path = join(dir, `hold-${holdMs}-${timeoutMs}.db`);
  setup(path, 1000);
  const holder = spawn("holder", { path, holdMs, gapMs: holdMs });
  const writer = spawn("writer", { path, timeoutMs, trials, spreadMs: 2 * holdMs, seed });
  await Promise.all([nextMessage(holder), nextMessage(writer)]);
  holder.send("go");
  writer.send("go");
  const { out } = await nextMessage(writer);
  holder.send("stop");
  await once(holder, "exit");
  return out;
}

async function promotion(dir, timeoutMs, immediate, trials) {
  const path = join(dir, `promo-${timeoutMs}-${immediate}.db`);
  setup(path, 1000);
  const a = spawn("upgrader", { path, timeoutMs, trials, immediate, seed: 1 });
  const b = spawn("upgrader", { path, timeoutMs, trials, immediate, seed: 2 });
  await Promise.all([nextMessage(a), nextMessage(b)]);
  a.send("go");
  b.send("go");
  const [ra, rb] = await Promise.all([nextMessage(a), nextMessage(b)]);
  return [...ra.out, ...rb.out];
}

async function freshOpen(dir, distIndex, trials) {
  const out = [];
  for (let i = 0; i < trials; i++) {
    const path = join(dir, `fresh-${i}.db`);
    const a = spawn("opener", { path, distIndex });
    const b = spawn("opener", { path, distIndex });
    await Promise.all([nextMessage(a), nextMessage(b)]);
    a.send("go");
    b.send("go");
    out.push(...(await Promise.all([nextMessage(a), nextMessage(b)])));
  }
  return out;
}

function commitTimes(dir, rows, trials) {
  const path = join(dir, `commit-${rows}.db`);
  setup(path, rows);
  const db = open(path, 0);
  const insert = db.prepare("INSERT INTO notes VALUES (?, ?, ?)");
  const out = [];
  for (let i = 0; i < trials; i++) {
    const t = now();
    insert.run(`c-${i}`, "x".repeat(200), new Date().toISOString());
    out.push({ ok: true, ms: now() - t });
  }
  db.close();
  return out;
}

async function main() {
  const outPath = process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : null;
  const quick = process.argv.includes("--quick");
  const dir = mkdtempSync(join(tmpdir(), "sqlite-contention-"));
  const distIndex = new URL("../../packages/core/dist/index.js", import.meta.url).href;
  const result = {
    runtime: {
      node: process.version,
      sqlite: new DatabaseSync(":memory:").prepare("SELECT sqlite_version() AS v").get().v,
      platform: platform(),
      release: release(),
      cpus: cpus().length,
      cpuModel: cpus()[0]?.model,
    },
    dir,
    commit: {},
    holdVsWait: [],
    promotion: [],
  };
  try {
    for (const rows of [1000, 100000]) {
      result.commit[rows] = summary(commitTimes(dir, rows, quick ? 50 : 500));
    }
    const holds = quick ? [5, 50] : [5, 50, 500, 2000];
    const waits = [0, 50, 250, 1000, 5000];
    for (const holdMs of holds) {
      for (const timeoutMs of waits) {
        const trials = quick ? 10 : holdMs >= 2000 ? 30 : holdMs >= 500 ? 50 : 200;
        const s = summary(await holdVsWait(dir, holdMs, timeoutMs, trials, holdMs + timeoutMs));
        result.holdVsWait.push({ holdMs, timeoutMs, ...s });
        console.error(`hold ${holdMs} wait ${timeoutMs}`, s);
      }
    }
    for (const immediate of [false, true]) {
      for (const timeoutMs of [0, 1000, 5000]) {
        const s = summary(await promotion(dir, timeoutMs, immediate, quick ? 50 : 500));
        result.promotion.push({ begin: immediate ? "IMMEDIATE" : "DEFERRED", timeoutMs, ...s });
        console.error(`promotion ${immediate} ${timeoutMs}`, s);
      }
    }
    const opens = await freshOpen(dir, distIndex, quick ? 5 : 50);
    result.freshOpen = {
      ...summary(opens),
      errors: [...new Set(opens.filter((o) => !o.ok).map((o) => o.message))],
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const json = JSON.stringify(result, null, 2);
  if (outPath) writeFileSync(outPath, json + "\n");
  else console.log(json);
}

const i = process.argv.indexOf("--role");
if (i >= 0) await child(process.argv[i + 1], JSON.parse(process.argv[i + 2]));
else await main();
