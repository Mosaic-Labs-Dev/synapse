import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { emptyStudentData, JsonFileStore } from "../src/index.js";

it("reads tagged paper shares saved with a course and ignores malformed ones", async () => {
  const dir = mkdtempSync(join(tmpdir(), "vanilla-papers-"));
  const store = new JsonFileStore(dir);
  expect(await store.paperShares("dev")).toEqual([]);
  writeFileSync(
    join(dir, "dev.json"),
    JSON.stringify({
      ...emptyStudentData("dev"),
      extraction: {
        papers: [{ itemShares: { a: 0.6, b: 0.4 } }, { itemShares: { a: "x" } }, {}],
      },
    }),
  );
  expect(await store.paperShares("dev")).toEqual([{ a: 0.6, b: 0.4 }]);
});
