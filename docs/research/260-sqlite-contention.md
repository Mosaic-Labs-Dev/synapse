# How long the local store should wait for a competing writer

[Research #260](https://github.com/Mosaic-Labs-Dev/vanilla/issues/260) · [Epic #78](https://github.com/Mosaic-Labs-Dev/vanilla/issues/78) · [C70](../parameters.md#c70) · [Proposed ADR-0083](../decisions/0083-sqlite-contention.md) · [script](../../scripts/research/sqlite-contention.mjs) · [raw results](260-sqlite-contention/linux-node24.json)

**Keep C70 at 5,000 ms for now, and take the write lock first in any
transaction that reads before it writes.** On one Linux machine, a finite
wait removed every lock failure for holds shorter than the wait, and the
calling thread was blocked only as long as the other process actually held
the lock, not for the whole wait. Waiting never helped a transaction that
read and then tried to write: about half of those failed at every wait.

This is **one platform** (Linux, ext4, a 4-core VM). macOS, Windows,
network or synced folders and slow disks are **unmeasured**, so C70 stays
Proposed and its value for them is **unverified**.

## Method

[`scripts/research/sqlite-contention.mjs`](../../scripts/research/sqlite-contention.mjs)
runs two Node processes against one WAL database with generated rows only
([ADR-0006](../decisions/0006-per-student-data-only.md)). Run it with
`node scripts/research/sqlite-contention.mjs out.json` after
`npm run build` (the last scenario uses the store's own `openDatabase`).

| Scenario | What runs | Measured |
| --- | --- | --- |
| Commit time | One process, single-row inserts into 1,000- and 100,000-row tables, 500 each | How long an ordinary write holds the lock |
| Hold versus wait | One process repeatedly holds the write lock (`BEGIN IMMEDIATE`) for 5, 50, 500 or 2,000 ms, then releases it for as long. The other makes single-row writes at random moments with a busy timeout of 0, 50, 250, 1,000 or 5,000 ms (200, 200, 50 and 30 writes per hold) | Failed writes (`SQLITE_BUSY`) and the time each write blocked its thread |
| Read then write | Two processes each run `BEGIN; SELECT; INSERT; COMMIT` 1,000 times, with `BEGIN` deferred or `IMMEDIATE`, at timeouts 0, 1,000 and 5,000 ms | Failures under the lock-promotion rule |
| Two starts | Two processes open a new file with `openDatabase` at the same moment, 50 times (100 opens) | Failed opens and opening time with the current migrations |

Runtime: Node 24.24.0, its bundled SQLite 3.54.1, Linux 6.18, 4 vCPUs.
Writes are synchronous in `node:sqlite`, so the time a write takes is also
how long it stalls the process's event loop.

## Results

**An ordinary write is short.** A single-row insert took 0.1 to 0.2 ms at the
median and at most 1.6 ms, at both table sizes. Long holds come from
migrations, bulk imports or long transactions, not from single writes.

**Hold versus wait** (failed writes out of n; time blocked at the 95th
percentile and maximum, ms):

| Hold | Wait 0 | Wait 50 | Wait 250 | Wait 1,000 | Wait 5,000 |
| --- | --- | --- | --- | --- | --- |
| 5 ms (n 200) | 112 failed | 0; 9 / 11 | 0; 9 / 19 | 0; 9 / 11 | 0; 9 / 10 |
| 50 ms (n 200) | 107 failed | 0; 51 / 52 | 0; 54 / 55 | 0; 55 / 57 | 0; 54 / 56 |
| 500 ms (n 50) | 27 failed | 26 failed | 11 failed | 0; 431 / 531 | 0; 531 / 531 |
| 2,000 ms (n 30) | 11 failed | 12 failed | 11 failed | 3 failed; 1,003 / 1,004 | 0; 1,932 / 2,032 |

- With no wait, about half of all writes failed whenever the other process
  held the lock half the time.
- Once the wait was longer than the hold, no write failed, and the time
  blocked tracked the hold, not the wait: with a 5,000 ms wait and 50 ms
  holds, no write blocked more than 56 ms.
- A wait shorter than the hold failed writes and blocked for the full wait
  before failing.

So a longer wait costs nothing while holds stay short. It only matters when
a hold is long, and then the choice is between a stall of up to the wait and
an error.

**Read then write:**

| `BEGIN` | Wait 0 | Wait 1,000 | Wait 5,000 |
| --- | --- | --- | --- |
| Deferred | 471 of 1,000 failed | 466 failed | 463 failed |
| `IMMEDIATE` | 500 failed | 1 failed (blocked 1,005 ms) | 0 failed (max 1,835 ms) |

A deferred transaction that has read cannot wait its way to a write once
another process has committed: SQLite returns `SQLITE_BUSY` at once, as its
[busy handler documentation](https://www.sqlite.org/c3ref/busy_handler.html)
warns. The timeout made no difference. Taking the write lock first with
`BEGIN IMMEDIATE`, as [ADR-0083](../decisions/0083-sqlite-contention.md)
already does for migrations, removed the failures. Under this constant
two-way contention, though, waits were uneven: one write waited 1,005 ms and
failed at 1,000, and the worst at 5,000 was 1,835 ms, although each
transaction held the lock for about 1 to 6 ms. The busy handler sleeps and
retries rather than queueing, so a waiter can lose repeatedly. A 1,000 ms
wait is therefore not a safe floor even when holds are short.

**Two starts:** all 100 concurrent opens of a fresh file succeeded, at
36 ms median and 49 ms at most, with the WAL retry and `BEGIN IMMEDIATE`
migration from #261.

## Recommendation per deployment

| Deployment | Recommendation | Evidence |
| --- | --- | --- |
| Desktop app or local MCP server on Linux | C70 = 5,000 ms (unchanged). Writes that read first use `BEGIN IMMEDIATE` | Measured here |
| macOS and Windows | Same value, **unverified** | Not measured. Rerun the script there before accepting C70 |
| Database on a network or synced folder | Not supported by this measurement. SQLite [warns against](https://www.sqlite.org/useovernet.html) sharing a database over a network file system | Documentation only |
| A process that must stay responsive while waiting (for example an MCP server answering several clients) | Consider running the store off the main thread, so a wait blocks one worker instead of the event loop. **Not measured** | The stalls above are on the calling thread |

Any long-running write (a migration on a large file, an import) can block
the other process for its full length, up to C70, and then fail it. Keeping
such work in short transactions matters more than the exact wait.

## Limits

- One machine, one file system, one run of each cell; the 500 and 2,000 ms
  cells have 50 and 30 writes. The timing tables are descriptive, not
  intervals.
- The workload is synthetic: fixed hold lengths, 50% overlap, one table.
  Real contention (two app windows, an MCP server beside the desktop app)
  has not been observed, so how often holds of 500 ms or more occur is
  unknown.
- Upgrading a populated older database under contention was not timed;
  #261's tests cover its correctness, not its duration.
- Results depend on SQLite's busy handler, which can change between SQLite
  versions bundled with Node.
