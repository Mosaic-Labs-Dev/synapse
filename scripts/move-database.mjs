import console from "node:console";
import { lstatSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";
import { appDatabasePath, localDatabasePath, moveDatabase, openDatabase } from "@vanilla/core";

const [destination, ...extra] = process.argv.slice(2);
if (!destination || extra.length)
  throw new Error("Usage: npm run db:move -- <new-file|--app-data>");
const source = localDatabasePath();
const target = destination === "--app-data" ? appDatabasePath() : resolve(destination);
// openDatabase would otherwise create a fresh database at a misspelled path.
if (!lstatSync(source).isFile()) throw new Error("Choose a regular database file.");
const db = openDatabase(source);
try {
  moveDatabase(db, target);
} finally {
  if (db.isOpen) db.close();
}
console.log("Moved database. Set VANILLA_DB_PATH in each app before restarting:", target);
