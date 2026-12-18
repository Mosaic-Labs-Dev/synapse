import { constants, lstatSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, posix, resolve, win32 } from "node:path";
import { fileURLToPath } from "node:url";

// src/ and dist/ have the same depth. npm runs each app from its own workspace.
const root = fileURLToPath(new URL("../../../", import.meta.url));

export function localDataDirectory(): string {
  const dir = process.env.VANILLA_DATA_DIR?.trim();
  if (dir === "") throw new Error("Choose a data directory or unset VANILLA_DATA_DIR.");
  return resolve(root, dir ?? ".data");
}

/** Per-user, local application data. A SQLite WAL must stay on a local disk. */
export function appDatabasePath(
  platform = process.platform,
  env = process.env,
  home = homedir(),
): string {
  if (platform === "win32") {
    const local = env.LOCALAPPDATA;
    if (!local || !win32.isAbsolute(local)) throw new Error("Set LOCALAPPDATA or VANILLA_DB_PATH.");
    return win32.join(local, "Vanilla", "vanilla.db");
  }
  if (platform === "darwin") {
    return posix.join(home, "Library", "Application Support", "Vanilla", "vanilla.db");
  }
  // The XDG Base Directory specification ignores relative paths.
  const base = env.XDG_DATA_HOME;
  return posix.join(
    base && posix.isAbsolute(base) ? base : posix.join(home, ".local/share"),
    "vanilla",
    "vanilla.db",
  );
}

export function localDatabasePath(dataDir = localDataDirectory(), base = root): string {
  const override = process.env.VANILLA_DB_PATH?.trim();
  if (override) return override === ":memory:" ? override : resolve(base, override);

  // Keep custom data folders isolated. The MCP installer passes the default
  // .data explicitly, so compare resolved paths rather than testing the env var.
  const previous = join(dataDir, "vanilla.db");
  const path =
    dataDir !== resolve(base, ".data") || lstatSync(previous, { throwIfNoEntry: false })
      ? previous
      : appDatabasePath();
  mkdirSync(dirname(path), { recursive: true, mode: constants.S_IRWXU });
  return path;
}
