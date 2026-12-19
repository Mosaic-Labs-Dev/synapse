// Issues another access key for an existing self-hosted student (ADR-0126),
// for example one per device.
//
//   npm run mcp:add-key -- --student <id>
//
// Prints the key once. The store keeps only a digest of it. The local stdio
// student never holds a key and is refused.

import { openDatabase } from "@vanilla/core";
import { databasePath } from "./data-dir.js";
import { addKeyCommand } from "./key-commands.js";

const db = openDatabase(databasePath);
try {
  const result = addKeyCommand(db, process.argv.slice(2));
  for (const line of result.lines) (result.ok ? console.log : console.error)(line);
  if (!result.ok) process.exitCode = 1;
} finally {
  db.close();
}
