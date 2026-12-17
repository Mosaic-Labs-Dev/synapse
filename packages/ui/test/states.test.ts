import { describe, expect, it } from "vitest";
import { stateHtml, stateText, type FailureReason } from "@synapse/ui";

describe("screen states", () => {
  it("points an empty course to the upload", () => {
    expect(stateText({ kind: "empty" })).toBe(
      "No course yet. Add your lecture notes and past papers to build your course.",
    );
    const html = stateHtml({ kind: "empty" });
    expect(html).toContain('class="synapse-state synapse-state-empty"');
    expect(html).not.toContain("role=");
  });

  it("announces work in progress politely and escapes the step", () => {
    expect(stateText({ kind: "working", step: "Reading your notes" })).toBe("Reading your notes…");
    expect(stateHtml({ kind: "working", step: "Sorting <files>" })).toBe(
      '<div class="synapse-state synapse-state-working" role="status">' +
        '<p class="synapse-state-title">Sorting &#60;files&#62;…</p></div>',
    );
    expect(stateHtml({ kind: "working", step: "x" })).not.toContain("aria-busy");
  });

  it.each(["model", "storage", "files", "connection"] as FailureReason[])(
    "shows only a fixed %s message as an alert",
    (reason) => {
      const html = stateHtml({ kind: "error", reason, retry: "Try again" });
      expect(html).toMatch(/^<div class="synapse-state synapse-state-error" role="alert">/);
      expect(html).toContain('<button type="button" data-action="retry">Try again</button>');
      expect(stateText({ kind: "error", reason })).toMatch(/^[A-Z][^<>]+\.$/);
    },
  );

  it("cannot show a raw error, because errors take a reason, not a message", () => {
    const leaked = { kind: "error", reason: "model", message: "sk-secret 401" } as never;
    expect(stateHtml(leaked)).not.toContain("sk-secret");
    expect(stateText(leaked)).not.toContain("sk-secret");
  });

  it("has no motion, so reduced-motion users see the same states", () => {
    for (const state of [
      { kind: "empty" },
      { kind: "working", step: "Saving" },
      { kind: "error", reason: "files", retry: "Retry" },
    ] as const) {
      expect(stateHtml(state)).not.toMatch(/style=|animation|transition|<svg|<progress/);
    }
  });
});
