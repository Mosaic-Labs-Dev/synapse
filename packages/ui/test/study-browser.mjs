// Generate an offline browser check using the same assets the host receives.
import { stdout } from "node:process";
import { inlineTokenCss, studyAssets } from "../src/inline.ts";

async function exercise(mount) {
  const { document, Event, KeyboardEvent } = globalThis;
  const root = document.querySelector("main");
  const result = document.querySelector("output");
  function check(ok, message) {
    if (!ok) {
      result.textContent = "FAIL " + message;
      throw new Error(message);
    }
  }
  const notes = [];
  const drafts = new Map();
  let prompt = "first";
  root.setAttribute("data-artwork", "");
  const menu = mount(root, {
    productName: "Vanilla",
    welcome: true,
    onFeedback: (text) => notes.push(text),
    onDraft: (text) => drafts.set(prompt, text),
    getDraft: () => drafts.get(prompt),
  });
  check(!(await menu.artworkReady) && !root.hasAttribute("data-artwork"), "missing art");
  check(menu.tools.hidden, "welcome");
  menu.setWelcome(false);
  check(menu.logo.textContent.trim() === "Vanilla", "visible name");
  menu.logo.click();
  check(menu.sound.hidden && document.activeElement === menu.field, "text only");
  menu.field.value = "a sentence with several words that can wrap";
  menu.field.dispatchEvent(new Event("input"));
  check(menu.field.scrollHeight <= menu.field.clientHeight, "first input fits beside send");
  menu.field.value = "<em>repeat</em>";
  menu.field.dispatchEvent(new Event("input"));
  function key(value, extras) {
    menu.field.dispatchEvent(
      new KeyboardEvent("keydown", { key: value, bubbles: true, ...extras }),
    );
  }
  key("Enter", { isComposing: true });
  key("Enter", { shiftKey: true });
  check(!notes.length, "composition");
  key("Escape");
  check(menu.panel.hidden && document.activeElement === menu.logo, "return focus");
  prompt = "second";
  menu.open();
  check(!menu.field.value, "separate draft");
  menu.close();
  prompt = "first";
  menu.open();
  key("Enter");
  check(!drafts.get("first"), "submitted draft cleared");
  check(notes.length === 1 && notes[0] === "<em>repeat</em>" && !menu.field.value, "literal draft");
  const second = document.createElement("main");
  second.setAttribute("data-study", "");
  document.body.append(second);
  let enabled;
  const other = mount(second, {
    productName: "Vanilla",
    artwork: { symbol: "data:image/png,broken" },
    onSoundChange: (on) => (enabled = on),
  });
  check(
    !(await other.artworkReady) &&
      !second.hasAttribute("data-artwork") &&
      globalThis.getComputedStyle(other.logo.querySelector(".study-mark")).fontSize !== "0px",
    "failed image",
  );
  other.open();
  check(other.field.parentElement.hidden && !other.sound.hidden, "sound only");
  other.sound.click();
  check(enabled && other.sound.getAttribute("aria-checked") === "true", "sound change");
  menu.destroy();
  check(!root.querySelector(".study-tools") && !other.panel.hidden, "independent teardown");
  root.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  check(other.panel.hidden, "outside pointer");
  other.destroy();
  check(!second.childElementCount, "cleanup");
  const valid = mount(second, {
    artwork: {
      symbol:
        "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='4' height='4'/%3E",
    },
    onFeedback() {},
  });
  check((await valid.artworkReady) && second.hasAttribute("data-artwork"), "decoded local image");
  valid.destroy();
  check(!second.hasAttribute("data-artwork"), "clear artwork on unmount");
  second.remove();
  result.textContent = "PASS";
}

const assets = studyAssets();
stdout.write(`<!doctype html><meta charset="utf-8"><title>Vanilla study menu</title>
<style>${inlineTokenCss()}\n${assets.css}</style>
<main data-study><output class="study-sheet">Checking…</output></main>
<script type="module">${assets.module}\nawait (${exercise})(mountStudyMenu)</script>`);
