// Dictation through the browser's own speech recognition (#180, ADR-0150).
import { JSDOM } from "jsdom";
import { describe, expect, it, vi } from "vitest";
import { courseView } from "../src/course.js";
// @ts-expect-error The browser module ships without type declarations.
import { DICTATION_NOTE, mountAnswerInput } from "../assets/study.mjs";
// @ts-expect-error The browser module ships without type declarations.
import { mountCourse } from "../assets/course.mjs";

/* eslint-disable @typescript-eslint/no-explicit-any */
class FakeSpeech {
  static last: FakeSpeech | undefined;
  lang = "";
  onresult: ((event: unknown) => void) | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  start = vi.fn(() => {
    FakeSpeech.last = this;
  });
  abort = vi.fn();
  say(words: string) {
    this.onresult?.({ results: [[{ transcript: words }]] });
  }
}

function answerArea(speech: boolean, options: Record<string, unknown> = {}) {
  const dom = new JSDOM(
    `<!doctype html><html lang="en-GB"><body><main data-study></main></body></html>`,
  );
  const window = dom.window as any;
  if (speech) window.webkitSpeechRecognition = FakeSpeech;
  const root = window.document.querySelector("main");
  const input = mountAnswerInput(root, { label: "Answer", ...options });
  const note = root.querySelector(".study-dictation-note");
  return { window, root, input, note };
}

describe("answer area dictation", () => {
  it("shows no microphone where the browser has no speech recognition", () => {
    const { input, note } = answerArea(false);
    expect(input.micButton).toBeNull();
    expect(note.hidden).toBe(true);
  });

  it("can be turned off by the host", () => {
    expect(answerArea(true, { dictation: false }).input.micButton).toBeNull();
  });

  it("says the browser may send audio, and inserts what it hears for correction", () => {
    const { window, input, note } = answerArea(true);
    expect(note.hidden).toBe(false);
    expect(note.textContent).toBe(DICTATION_NOTE);
    expect(input.micButton.getAttribute("aria-label")).toBe("Dictate your answer");
    input.field.value = "x = ";
    input.field.setSelectionRange(4, 4);
    const typed = vi.fn();
    input.field.addEventListener("input", typed);
    input.micButton.click();
    const rec = FakeSpeech.last!;
    expect(rec.start).toHaveBeenCalledOnce();
    expect(rec.lang).toBe("en-GB");
    expect(input.micButton.getAttribute("aria-pressed")).toBe("true");
    rec.say("four");
    expect(input.field.value).toBe("x = four");
    expect(typed).toHaveBeenCalledOnce();
    expect(input.micButton.getAttribute("aria-pressed")).toBe("false");
    expect(window.document.activeElement).toBe(input.field);
  });

  it("stops on a second tap, on an error and when the area is removed", () => {
    const { input, note } = answerArea(true);
    input.micButton.click();
    const first = FakeSpeech.last!;
    input.micButton.click();
    expect(first.abort).toHaveBeenCalledOnce();
    expect(input.micButton.getAttribute("aria-pressed")).toBe("false");

    input.micButton.click();
    FakeSpeech.last!.onerror!();
    expect(note.textContent).toBe("Dictation stopped. Type your answer instead.");
    expect(input.micButton.getAttribute("aria-pressed")).toBe("false");

    input.micButton.click();
    const last = FakeSpeech.last!;
    input.destroy();
    expect(last.abort).toHaveBeenCalledOnce();
  });

  it("does not listen while the field is read-only", () => {
    const { input } = answerArea(true);
    FakeSpeech.last = undefined;
    input.field.readOnly = true;
    input.micButton.click();
    expect(FakeSpeech.last).toBeUndefined();
  });
});

describe("course page dictation", () => {
  function course(speech: boolean) {
    const dom = new JSDOM(
      `<!doctype html><html lang="en"><body><main data-course="saved">${courseView.html}</main></body></html>`,
    );
    const window = dom.window as any;
    window.scrollTo = () => {};
    window.matchMedia = () => ({ matches: true });
    if (speech) window.SpeechRecognition = FakeSpeech;
    const root = window.document.querySelector("main");
    mountCourse(root, {
      logo: "",
      audio: { pause() {}, play: async () => {}, addEventListener() {} },
      soundEnabled: () => false,
      setSoundEnabled() {},
      next: async () => ({ token: "e1", prompt: "Example" }),
      compare: async () => ({}),
    });
    const mics = [...root.querySelectorAll(".mic:not(.photo)")] as any[];
    return { root, mics, notice: root.querySelector("#notice") };
  }

  it("shows no microphone without speech recognition", () => {
    expect(course(false).mics).toHaveLength(0);
  });

  it("tells the student while listening that audio may go to the browser's maker", () => {
    const { root, mics, notice } = course(true);
    expect(mics.length).toBe(root.querySelectorAll("textarea").length);
    const field = mics[0].previousElementSibling;
    mics[0].click();
    expect(notice.textContent).toMatch(/may send audio to its maker/);
    FakeSpeech.last!.say("hello");
    expect(field.value).toContain("hello");
    expect(notice.textContent).toBe("");
    expect(mics[0].getAttribute("aria-pressed")).toBe("false");
  });
});
