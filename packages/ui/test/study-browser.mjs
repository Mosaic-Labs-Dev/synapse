// Generate an offline browser check using the same assets the host receives.
import { stdout } from "node:process";
import { inlineTokenCss, studyAssets } from "../src/inline.ts";

function exercise(mount) {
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
  const menu = mount(root, { welcome: true, onFeedback: (text) => notes.push(text) });
  check(menu.tools.hidden, "welcome");
  menu.setWelcome(false);
  menu.logo.click();
  check(menu.sound.hidden && document.activeElement === menu.field, "text only");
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
  menu.open();
  key("Enter");
  check(notes.length === 1 && notes[0] === "<em>repeat</em>" && !menu.field.value, "literal draft");
  const second = document.createElement("main");
  second.setAttribute("data-study", "");
  document.body.append(second);
  let enabled;
  const other = mount(second, { onSoundChange: (on) => (enabled = on) });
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
  second.remove();
  result.textContent = "PASS";
}

const assets = studyAssets();
stdout.write(`<!doctype html><meta charset="utf-8"><title>Vanilla study menu</title>
<style>${inlineTokenCss()}\n${assets.css}</style>
<main data-study><output class="study-sheet">Checking…</output></main>
<script type="module">${assets.module}\n(${exercise})(mountStudyMenu)</script>`);
