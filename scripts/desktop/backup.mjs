// Standalone recovery utility. No build, application startup, provider,
// migrations or third-party packages are needed to save an existing course.
import {
  constants,
  lstatSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve, win32 } from "node:path";
import process from "node:process";
import { createInterface } from "node:readline/promises";
import { backup, DatabaseSync } from "node:sqlite";
import { parseEnv } from "node:util";
import { desktopStorage, StorageError } from "./storage.mjs";

// Electron uses appData/productName for userData. Keep the name tied to
// package.json and match host.mjs. Always confirm the actual pair with the user.
export function desktopProfile(platform, env, home) {
  const { productName } = JSON.parse(
    readFileSync(join(import.meta.dirname, "package.json"), "utf8"),
  );
  if (productName !== "Vanilla") throw new StorageError("Check the installed desktop release.");
  if (platform === "win32") {
    if (!env.APPDATA || !win32.isAbsolute(env.APPDATA))
      throw new StorageError("Check the Windows AppData folder.");
    return win32.join(env.APPDATA, productName);
  }
  if (platform === "darwin") return join(home, "Library", "Application Support", productName);
  const base = env.XDG_CONFIG_HOME || join(home, ".config");
  if (!isAbsolute(base)) throw new StorageError("Check the desktop profile folder.");
  return join(base, productName);
}

function checkHome(home) {
  const owner = lstatSync(home);
  if (
    !owner.isDirectory() ||
    (process.platform !== "win32" &&
      (owner.uid !== process.geteuid() || owner.mode & (constants.S_IWGRP | constants.S_IWOTH)))
  )
    throw new StorageError("Use a private home folder.");
}

// Check the outer shape of the desktop record before copying any bytes.
// The full StudentData parser and practice replay still belong to the app.
function checkCourse(bytes) {
  const { learner, map, queue, profile } = JSON.parse(bytes.toString("utf8"));
  const object = (value) => value && typeof value === "object" && !Array.isArray(value);
  if (
    learner?.studentId !== "dev" ||
    ![learner.abilities, learner.fsrs, learner.tunableOverrides].every(object) ||
    !Array.isArray(map?.items) ||
    !map.items.every(
      (item) =>
        typeof item?.id === "string" && item.id && typeof item.label === "string" && item.label,
    ) ||
    !Array.isArray(map.edges) ||
    (map.learnTogether !== undefined && !Array.isArray(map.learnTogether)) ||
    !Array.isArray(queue) ||
    (profile !== undefined && typeof profile !== "string")
  )
    throw new StorageError("Check the saved course.");
}

function checkDatabase(copy) {
  const invalid = new StorageError("Check the saved study database and its version.");
  if (
    copy.prepare("PRAGMA quick_check").get()?.quick_check !== "ok" ||
    copy.prepare("PRAGMA foreign_key_check").get()
  )
    throw invalid;
  // An older installation can have a prefix of this release's migrations.
  // Do not run any migrations on either file while taking a backup.
  const names = readdirSync(resolve(import.meta.dirname, "../../packages/core/migrations"))
    .filter((name) => /^\d{4}_.+\.sql$/.test(name))
    .sort();
  const rows = copy
    .prepare("SELECT version, name, applied_at FROM schema_migrations ORDER BY version")
    .all();
  if (
    !rows.length ||
    !rows.every(
      ({ name, version, applied_at }, index) =>
        name === names[index] && version === Number.parseInt(name, 10) && applied_at,
    )
  )
    throw invalid;
  if (!copy.prepare("SELECT id, created_at, updated_at FROM learners").get()?.id) throw invalid;
  const tables = new Set(
    copy
      .prepare("SELECT name FROM sqlite_schema WHERE type='table'")
      .all()
      .map((row) => row.name),
  );
  const required = [
    [1, "schema_migrations"],
    [1, "learners"],
    [1, "questions"],
    [1, "answers"],
    [13, "practice_questions"],
    [14, "guided_activities"],
    [15, "pending_lessons"],
  ];
  for (const [version, name] of required)
    if (rows.at(-1).version >= version && !tables.has(name)) throw invalid;
}

async function snapshot(path, target) {
  // The target belongs to this run and starts empty. SQLite's backup API
  // includes committed WAL pages, unlike a raw copy of the main file.
  const source = new DatabaseSync(path, { readOnly: true });
  try {
    writeFileSync(target, "", { flag: "wx", mode: constants.S_IRUSR | constants.S_IWUSR });
    await backup(source, target);
  } finally {
    source.close();
  }
  const copy = new DatabaseSync(target);
  try {
    checkDatabase(copy);
  } finally {
    copy.close();
  }
}

export async function backupStudy({ root, userData, home }, confirm) {
  checkHome(home);
  const file = join(root, ".env");
  const config = lstatSync(file);
  if (!config.isFile() || config.nlink !== 1) throw new StorageError("Check the local .env file.");
  const env = parseEnv(readFileSync(file, "utf8"));
  const select = () =>
    desktopStorage(env, join(root, "packages", "web"), userData, { readOnly: true });
  const { dir, path } = select();
  const database = path !== ":memory:" && lstatSync(path, { bigint: true, throwIfNoEntry: false });
  if (!database || !database.isFile()) throw new StorageError("A saved database is required.");
  const course = join(dir, "dev.json");
  const original = readFileSync(course);
  checkCourse(original);
  if (!(await confirm({ course, path, home }))) return;
  checkHome(home);
  const unchanged = () => {
    const current = select();
    const now = lstatSync(path, { bigint: true });
    if (
      current.dir !== dir ||
      current.path !== path ||
      now.dev !== database.dev ||
      now.ino !== database.ino ||
      !original.equals(readFileSync(course))
    )
      throw new StorageError("The course changed. Close both apps before trying again.");
  };
  unchanged();
  const folder = mkdtempSync(join(home, "Vanilla-Backup-"));
  try {
    await snapshot(path, join(folder, "synapse.db"));
    const output = join(folder, "dev.json");
    writeFileSync(output, original, { flag: "wx", mode: constants.S_IRUSR | constants.S_IWUSR });
    if (!original.equals(readFileSync(output)))
      throw new StorageError("The course copy failed verification.");
    unchanged();
    return folder;
  } catch (error) {
    rmSync(folder, { recursive: true, force: true });
    throw error;
  }
}

async function approve({ course, path, home }) {
  if ([course, path, home].some((value) => /\p{Cc}/u.test(value)))
    throw new StorageError("Check the data paths.");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    process.stdout.write(
      "Close desktop and browser study. Confirm the two source files.\n" +
        course +
        "\n" +
        path +
        "\nA new private backup folder will be created under " +
        home +
        "\n",
    );
    const answer = await rl.question("Back up these files? [y/N] ");
    return answer.trim().toLowerCase() === "y";
  } finally {
    rl.close();
  }
}

if (
  import.meta.main ??
  (process.argv[1] && realpathSync(process.argv[1]) === import.meta.filename)
) {
  try {
    const home = homedir();
    const folder = await backupStudy(
      {
        root: resolve(import.meta.dirname, "../.."),
        userData: desktopProfile(process.platform, process.env, home),
        home,
      },
      approve,
    );
    if (folder)
      process.stdout.write(
        "Backup saved. File copy and SQLite integrity checked.\n" +
          folder +
          "\nKeep this folder private. Open it in Vanilla to verify your course and progress.\n",
      );
    else process.stdout.write("Cancelled. No backup made.\n");
  } catch (error) {
    const detail =
      error instanceof StorageError
        ? error.message
        : "Check .env, both saved files, folder permissions and available space.";
    process.stderr.write("Backup failed. " + detail + "\nSee scripts/desktop/README.md.\n");
    process.exitCode = 1;
  }
}
