// Marked practice has one extra action, Explain, and no separate Skip (ADR-0160).
import { JSDOM } from "jsdom";
import { expect, it } from "vitest";
import { courseView } from "../src/course.js";
// @ts-expect-error The browser module ships without type declarations.
import { mountCourse } from "../assets/course.mjs";

/* eslint-disable @typescript-eslint/no-explicit-any */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(turns: object[], host: object = {}) {
  const dom = new JSDOM(
    `<!doctype html><html lang="en"><body><main data-course="saved">${courseView.html}</main></body></html>`,
  );
  const window = dom.window as any;
  window.scrollTo = () => {};
  window.matchMedia = () => ({ matches: true });
  const calls: string[] = [];
  const root = window.document.querySelector("main");
  mountCourse(root, {
    logo: "",
    audio: { pause() {}, play: async () => {}, addEventListener() {} },
    soundEnabled: () => false,
    setSoundEnabled() {},
    next: async () => ({ token: "e1", prompt: "Example" }),
    compare: async () => ({}),
    practice: async () => {
      calls.push("practice");
      return turns.shift();
    },
    endPlacement: async () => ({ ended: true }),
    explain: async (token: string) => {
      calls.push("explain:" + token);
      return { lesson: '<article class="vanilla-lesson">Passage</article>' };
    },
    moveOn: async (token: string) => {
      calls.push("move-on:" + token);
      return { moved: true };
    },
    mark: async () => ({ score: 1, feedback: "", quote: "q", fileName: "L1.pdf", pages: [2] }),
    ...host,
  });
  const get = (id: string) => root.querySelector("#" + id);
  const visibleExtras = () =>
    ["explain", "skip-placement"].filter((id) => !get(id).hidden && get(id).textContent);
  return { dom, calls, get, visibleExtras, root };
}

it("shows exactly one extra button, Explain, which becomes Move on after the explanation", async () => {
  const { dom, calls, get, visibleExtras, root } = setup([
    { token: "t1", prompt: "Taught" },
    { token: "t2", prompt: "Next one" },
  ]);
  await settle();
  get("next").click();
  await settle();
  expect(get("question").textContent).toBe("Taught");
  expect(visibleExtras()).toEqual(["explain"]);
  expect(get("explain").textContent).toBe("Explain");
  // There is no Skip button anywhere on the question screen.
  expect(root.textContent).not.toMatch(/\bSkip\b(?! the check)/u);

  get("answer").value = "half way";
  get("explain").click();
  await settle();
  expect(calls).toEqual(["practice", "explain:t1"]);
  expect(get("lesson").hidden).toBe(false);
  expect(get("lesson").textContent).toContain("Passage");
  expect(visibleExtras()).toEqual(["explain"]);
  expect(get("explain").textContent).toBe("Move on");
  // The question and the draft answer are still there.
  expect(get("question").textContent).toBe("Taught");
  expect(get("answer").value).toBe("half way");

  get("explain").click();
  await settle();
  await settle();
  expect(calls).toEqual(["practice", "explain:t1", "move-on:t1", "practice"]);
  expect(get("question").textContent).toBe("Next one");
  expect(get("explain").textContent).toBe("Explain");
  dom.window.close();
});

it("lets the student answer after Explain without moving on", async () => {
  const { dom, calls, get } = setup([{ token: "t1", prompt: "Taught" }]);
  await settle();
  get("next").click();
  await settle();
  get("explain").click();
  await settle();
  get("answer").value = "6";
  get("next").click();
  await settle();
  expect(calls).toEqual(["practice", "explain:t1"]);
  expect(get("mark-result").hidden).toBe(false);
  expect(get("explain").hidden).toBe(true);
  dom.window.close();
});

it("offers no Explain on the placement check, only the existing way to skip the check", async () => {
  const { dom, get, visibleExtras } = setup([{ token: "p1", prompt: "Check", placement: true }]);
  await settle();
  get("next").click();
  await settle();
  expect(get("explain").hidden).toBe(true);
  expect(visibleExtras()).toEqual(["skip-placement"]);
  dom.window.close();
});

it("keeps the question open and says so when Explain fails", async () => {
  const { dom, calls, get } = setup([{ token: "t1", prompt: "Taught" }], {
    explain: async () => {
      throw new Error("offline");
    },
  });
  await settle();
  get("next").click();
  await settle();
  get("explain").click();
  await settle();
  expect(get("message").textContent).toContain("Couldn’t explain");
  expect(get("explain").textContent).toBe("Explain");
  expect(get("explain").disabled).toBe(false);
  expect(calls).toEqual(["practice"]);
  dom.window.close();
});
