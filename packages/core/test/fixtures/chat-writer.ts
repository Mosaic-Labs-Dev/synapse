// Both processes connect to the same already migrated WAL file before writing.
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { TutorLog } from "../../src/db/tutor-log.js";

const [file, learner, writer, count] = process.argv.slice(2);
if (!file || !learner || !writer || !count) throw new Error("Missing chat writer arguments");

// Test the finite wait proposed in #261 (C70 at 6dc739a) without changing
// the application's lock policy on branches that don't have that change.
const db = new DatabaseSync(file, { timeout: 5000 });
try {
  // This disposable fixture measures lock acquisition and answer ownership.
  // Keep both processes on the same WAL file, without timing 1,000 disk syncs.
  // This setting is local to each test connection and cannot test durability.
  db.exec("PRAGMA synchronous = OFF");
  const log = new TutorLog(db);
  process.send!("ready");
  await once(process, "message");
  for (let i = 0; i < Number(count); i++) {
    if (!log.addAnswer(learner, "Shared prompt", writer + i)) {
      throw new Error("Distinct chat answer was suppressed");
    }
  }
} finally {
  db.close();
}
