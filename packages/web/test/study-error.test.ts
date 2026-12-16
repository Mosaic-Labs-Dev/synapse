import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { LlmOutputError } from "@synapse/core";
import { studyError } from "../src/study-error.js";

it("recognises SQLite exhaustion without filling the disk", () => {
  const db = new DatabaseSync(":memory:");
  try {
    expect.assertions(1);
    db.exec("PRAGMA max_page_count = 1; CREATE TABLE x(id)");
  } catch (error) {
    expect(studyError(error)).toContain("storage is full");
  } finally {
    db.close();
  }
});
it("never displays untrusted reply or error details", () => {
  expect(studyError(new LlmOutputError("secret", "malformed"))).toBe(
    "The model’s reply failed validation. Try again.",
  );
  expect(studyError(new Error("secret"))).toBeUndefined();
  expect(studyError({ code: "ENOSPC" })).toContain("storage is full");
});
