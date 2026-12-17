// Issues a private access key for a self-hosted server (ADR-0126).
//
//   npm run mcp:add-student
//
// Creates a new student and prints their key once. The store keeps only a
// digest of it, so it can't be shown again: give it to the student, who adds
// it to their MCP client as `Authorization: Bearer <key>`.

import { AccessKeys, openDatabase } from "@synapse/core";
import { databasePath } from "./data-dir.js";

const db = openDatabase(databasePath);
const { learnerId, key } = new AccessKeys(db).issue();
db.close();
console.log(`Student ${learnerId}`);
console.log(`Access key (shown once): ${key}`);
