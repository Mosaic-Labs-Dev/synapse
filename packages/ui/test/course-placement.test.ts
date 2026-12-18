// Marked practice shows the placement check (ADR-0147) and the stop rule's
// suggestion (ADR-0054) from the host's replies.
import { JSDOM } from "jsdom";
import { expect, it } from "vitest";
import { courseView } from "../src/course.js";
// @ts-expect-error The browser module ships without type declarations.
import { mountCourse } from "../assets/course.mjs";

/* eslint-disable @typescript-eslint/no-explicit-any */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

it("offers to skip the placement check, then passes on a stop suggestion and carries on", async () => {
  const dom = new JSDOM(
    `<!doctype html><html lang="en"><body><main data-course="saved">${courseView.html}</main></body></html>`,
  );
  const window = dom.window as any;
  window.scrollTo = () => {};
  window.matchMedia = () => ({ matches: true });
  const turns = [
    { token: "p1", prompt: "Check", placement: true },
    { token: "t1", prompt: "Taught" },
    { token: "t2", prompt: "Again" },
  ];
  const calls: string[] = [];
  const root = window.document.querySelector("main");
  mountCourse(root, {
    logo: "",
    audio: { pause() {}, play: async () => {}, addEventListener() {} },
    soundEnabled: () => false,
    setSoundEnabled() {},
    next: async () => ({ token: "e1", prompt: "Example" }),
    compare: async () => ({}),
    practice: async (carryOn: boolean) => {
      calls.push(`practice:${carryOn}`);
      return turns.shift();
    },
    endPlacement: async () => {
      calls.push("end");
      return { ended: true };
    },
    mark: async () => ({
      score: 1,
      feedback: "",
      quote: "q",
      fileName: "L1.pdf",
      pages: [2],
      stopSuggestion: { reason: "break", message: "A short break now would help." },
    }),
  });
  await settle();
  const get = (id: string) => root.querySelector("#" + id);
  get("next").click();
  await settle();
  expect(get("question").textContent).toBe("Check");
  expect(get("message").textContent).toContain("Quick check");
  expect(get("skip-placement").hidden).toBe(false);

  get("skip-placement").click();
  await settle();
  await settle();
  expect(calls).toEqual(["practice:false", "end", "practice:false"]);
  expect(get("question").textContent).toBe("Taught");
  expect(get("skip-placement").hidden).toBe(true);

  get("answer").value = "6";
  get("next").click();
  await settle();
  expect(get("message").textContent).toContain("A short break now would help.");
  get("next").click();
  await settle();
  expect(calls.at(-1)).toBe("practice:true");
  dom.window.close();
});
