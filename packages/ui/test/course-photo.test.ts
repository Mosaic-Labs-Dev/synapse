// Marked practice can take a photo of working instead of typed text (#705).
import { JSDOM } from "jsdom";
import { expect, it, vi } from "vitest";
import { courseView } from "../src/course.js";
// @ts-expect-error The browser module ships without type declarations.
import { mountCourse } from "../assets/course.mjs";

/* eslint-disable @typescript-eslint/no-explicit-any */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

async function setup(markPhoto: (...args: unknown[]) => Promise<unknown>, withPhoto = true) {
  const dom = new JSDOM(
    `<!doctype html><html lang="en"><body><main data-course="saved">${courseView.html}</main></body></html>`,
  );
  const window = dom.window as any;
  window.scrollTo = () => {};
  window.matchMedia = () => ({ matches: true });
  const root = window.document.querySelector("main");
  const mark = vi.fn(async () => ({
    score: 1,
    feedback: "",
    quote: "q",
    fileName: "L1.pdf",
    pages: [2],
  }));
  mountCourse(root, {
    logo: "",
    audio: { pause() {}, play: async () => {}, addEventListener() {} },
    soundEnabled: () => false,
    setSoundEnabled() {},
    next: async () => ({ token: "e1", prompt: "Example" }),
    compare: async () => ({}),
    practice: async () => ({ token: "t1", prompt: "First" }),
    mark,
    ...(withPhoto ? { markPhoto } : {}),
  });
  await settle();
  const get = (id: string) => root.querySelector("#" + id);
  get("next").click();
  await settle();
  const button = root.querySelector(".photo");
  const picker = root.querySelector('#response input[type="file"]');
  function pick(type = "image/png") {
    const file = new window.File([new Uint8Array([104, 105])], "working.png", { type });
    Object.defineProperty(picker, "files", { value: [file], configurable: true });
    picker.dispatchEvent(new window.Event("change"));
  }
  return { window, root, get, button, picker, pick, mark };
}

it("sends the photo alone for marking and shows that the answer was a photo", async () => {
  const markPhoto = vi.fn(async () => ({
    score: 1,
    feedback: "",
    quote: "q",
    fileName: "L1.pdf",
    pages: [2],
  }));
  const { get, button, pick, mark, root } = await setup(markPhoto);
  expect(get("question").textContent).toBe("First");
  expect(button.hidden).toBe(false);
  get("answer").value = "typed";
  pick();
  expect(get("answer").value).toBe("");
  expect(get("answer").readOnly).toBe(true);
  expect(root.querySelector(".photo-status").textContent).toContain("working.png");
  get("next").click();
  await settle();
  await settle();
  expect(mark).not.toHaveBeenCalled();
  expect(markPhoto).toHaveBeenCalledWith(
    "t1",
    { mediaType: "image/png", data: "aGk=" },
    expect.any(Number),
  );
  expect(get("attempt").textContent).toBe("Photo of your working");
  expect(root.querySelector(".photo-status").hidden).toBe(true);
});

it("keeps the question open for typing when the model can't read photos", async () => {
  const markPhoto = vi.fn(async () => ({ unsupported: "Your model can't read photos." }));
  const { get, pick, root } = await setup(markPhoto);
  pick();
  get("next").click();
  await settle();
  await settle();
  expect(get("message").textContent).toBe("Your model can't read photos.");
  expect(get("answer").readOnly).toBe(false);
  expect(get("response").hidden).toBe(false);
  expect(root.querySelector(".photo-status").hidden).toBe(true);
});

it("refuses a file that isn't a supported image, and hides the button without photo marking", async () => {
  const { get, pick, root } = await setup(vi.fn());
  pick("application/pdf");
  expect(get("message").textContent).toMatch(/JPEG, PNG, GIF or WebP/);
  expect(root.querySelector(".photo-status").hidden).toBe(true);
  const without = await setup(vi.fn(), false);
  expect(without.button.hidden).toBe(true);
});
