import { mkdtemp, readdir, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { secretFile } from "../src/secret-file.js";

const folder = () => mkdtemp(join(tmpdir(), "vanilla-secret-"));

it("reads nothing before anything is written", async () => {
  expect(await secretFile(join(await folder(), "key.bin")).read()).toBeNull();
});

it("writes, replaces and removes the file, leaving no temporary files", async () => {
  const dir = await folder();
  const path = join(dir, "nested", "key.bin");
  const file = secretFile(path);
  await file.write(Buffer.from([1, 2, 3]));
  await file.write(Buffer.from([4, 5]));
  expect(await file.read()).toEqual(Buffer.from([4, 5]));
  expect(await readdir(join(dir, "nested"))).toEqual(["key.bin"]);
  await file.remove();
  await file.remove();
  expect(await file.read()).toBeNull();
});

it.skipIf(process.platform === "win32")("makes the file readable only by its owner", async () => {
  const path = join(await folder(), "key.bin");
  await secretFile(path).write(Buffer.from([1]));
  expect((await stat(path)).mode & 0o777).toBe(0o600);
});

it("surfaces read errors other than a missing file", async () => {
  const dir = await folder();
  // Reading a directory fails with EISDIR, not ENOENT.
  await expect(secretFile(dir).read()).rejects.toThrow();
});
