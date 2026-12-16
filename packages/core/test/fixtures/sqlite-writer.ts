// One independent process per connection. The parent releases both at each barrier.
import { once } from "node:events";
import { openDatabase } from "../../src/db/database.js";
import { TutorLog } from "../../src/db/tutor-log.js";

async function barrier() {
  process.send!("ready");
  await once(process, "message");
}

const [path, learnerId, label] = process.argv.slice(2);
if (!path) throw new Error("Missing test database path");
await barrier();
const db = openDatabase(path);
try {
  if (learnerId) {
    if (!label) throw new Error("Missing writer label");
    const log = new TutorLog(db);
    await barrier();
    for (let i = 0; i < 200; i++) log.addNote(learnerId, label + i);
  }
} finally {
  db.close();
}
