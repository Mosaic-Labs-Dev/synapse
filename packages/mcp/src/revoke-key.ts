// Revokes self-hosted access keys (ADR-0126).
//
//   npm run mcp:revoke-key -- --key               # then enter the key
//   echo "$KEY" | npm run mcp:revoke-key -- --key
//   npm run mcp:revoke-key -- --student <id>      # every key that student holds
//
// The key is read from standard input or a prompt, never from the command
// line. The student and their records stay in place.

import { openDatabase } from "@vanilla/core";
import { databasePath } from "./data-dir.js";
import { readKeyFrom, revokeKeyCommand } from "./key-commands.js";

const db = openDatabase(databasePath);
try {
  const result = await revokeKeyCommand(db, process.argv.slice(2), () =>
    readKeyFrom(process.stdin, process.stderr),
  );
  for (const line of result.lines) (result.ok ? console.log : console.error)(line);
  if (!result.ok) process.exitCode = 1;
} finally {
  db.close();
}
