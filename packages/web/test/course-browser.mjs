// Run from the repository root with Node and tsx. See ../COURSE.md.
// The sample server has no upload writer, filesystem store, key or live provider.
import { serve } from "@hono/node-server";
import { geometryProvider } from "./geometry-practice.mjs";
import { env } from "node:process";
import {
  emptyMap,
  emptyStudentData,
  openDatabase,
  extractMap,
  loadTunables,
  MemoryStore,
} from "@synapse/core";
import { geometryCourse } from "../../core/test/fixtures/geometry/course.ts";
import { coursePage } from "../src/course-page.ts";
import { createApp } from "../src/app.ts";

const store = new MemoryStore();
const { documents, llm } = geometryCourse();
const map = await extractMap(llm, documents, emptyMap(), { embedder: null });
await store.save({ ...emptyStudentData("dev"), map });
const db = openDatabase(":memory:");
const app = createApp({
  store,
  llm: geometryProvider(),
  scriptedDemo: true,
  tunables: await loadTunables(),
  practiceDb: () => db,
});

async function checkCourse() {
  const { document, KeyboardEvent, Event, MutationObserver } = globalThis;
  const get = (id) => document.getElementById(id);
  const answer = get("answer");
  const check = (ok, message) => {
    if (!ok) throw new Error(message);
  };
  const settled = () =>
    new Promise((resolve) => {
      const observer = new MutationObserver(() => {
        if (get("next").disabled) return;
        observer.disconnect();
        resolve();
      });
      observer.observe(get("next"), { attributes: true });
    });
  const enter = () =>
    answer.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", cancelable: true }));
  // A local response can arrive before this test module runs.
  if (get("next").disabled) await settled();
  await document.fonts.ready;
  check(document.activeElement === answer, "Answer not focused");
  check(get("question").textContent.includes("rectangle"), "First prompt missing");
  check(!get("quote") && !get("citation") && !get("practice"), "Extra learner controls");
  enter();
  check(!get("next").disabled && document.activeElement === answer, "Blank submission");
  const top = get("question").getBoundingClientRect().top;
  answer.value = "My answer <b>10</b>\n" + "Multiply the side lengths. ".repeat(20);
  answer.dispatchEvent(new Event("input"));
  check(get("question").getBoundingClientRect().top === top, "Moving prompt");
  check(document.documentElement.scrollWidth <= globalThis.innerWidth, "Page overflow");
  const settings = get("settings");
  const mark = settings.querySelector("summary");
  const draft = answer.value;
  check(!settings.hidden && !settings.open && !get("sound").checkVisibility(), "Menu open at rest");
  await new Promise((resolve) => {
    settings.addEventListener("toggle", resolve, { once: true });
    mark.click();
  });
  check(document.activeElement === get("note") && get("sound").checkVisibility(), "Menu missing");
  check(document.documentElement.scrollWidth <= globalThis.innerWidth, "Menu overflow");
  get("note").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  check(!settings.open && document.activeElement === mark && answer.value === draft, "Lost draft");
  // Exercise the real composer with a synthetic stroke and a local PNG.
  get("pen").click();
  const sketch = get("sketch");
  // Synthetic pointers have no native capture target.
  sketch.setPointerCapture = () => {};
  for (const type of ["pointerdown", "pointermove", "pointerup"]) {
    sketch.dispatchEvent(
      new globalThis.PointerEvent(type, { clientX: type === "pointerdown" ? 1 : 2 }),
    );
  }
  check(sketch.querySelector("polyline"), "Stroke missing");
  get("camera").click();
  const input = get("paper").querySelector("input:not([capture])");
  const png = await new Promise((resolve) => document.createElement("canvas").toBlob(resolve));
  async function choose() {
    const files = new globalThis.DataTransfer();
    files.items.add(new globalThis.File([png], "work.png", { type: png.type }));
    input.files = files.files;
    await new Promise((resolve) => {
      const observer = new MutationObserver(() => {
        if (get("photo-status").textContent === "Opening photo…") return;
        observer.disconnect();
        resolve();
      });
      observer.observe(get("photo-status"), { childList: true });
      input.dispatchEvent(new Event("change"));
    });
    check(!input.value && !get("preview").hidden, "Photo missing or input retained");
    return get("preview").firstChild;
  }
  const firstPhoto = await choose();
  check(firstPhoto !== (await choose()), "Photo not replaced");
  get("remove-photo").click();
  check(!get("preview").firstChild, "Photo not removed");
  const photo = await choose();
  const hasWorking = () => sketch.querySelector("polyline") && get("preview").firstChild === photo;
  check(document.documentElement.scrollWidth <= globalThis.innerWidth, "Working overflow");

  const send = globalThis.fetch;
  const attempts = [];
  globalThis.fetch = async (url, options) => {
    attempts.push(options.body);
    if (attempts.length === 1) throw new Error("Scripted failure");
    return send(url, options);
  };
  try {
    const failed = settled();
    enter();
    await failed;
    check(hasWorking() && !answer.readOnly, "Lost working after failure");
    const first = settled();
    enter();
    await first;
  } finally {
    globalThis.fetch = send;
  }
  const payload = JSON.parse(attempts[0]);
  check(attempts.length === 2 && attempts[0] === attempts[1], "Different retry");
  check(
    Object.keys(payload).sort().join() === "answer,consent,responseTimeMs,token" &&
      payload.answer === answer.value,
    "Unexpected answer payload",
  );
  check(hasWorking() && !get("working").hidden, "Lost working during comparison");
  check(
    get("attempt").textContent === answer.value && !get("attempt").children.length,
    "Lost answer or parsed HTML",
  );
  check(get("feedback").textContent.includes("length times its width"), "Missing correction");
  check(document.activeElement === get("mark-result"), "Feedback not focused");
  const second = settled();
  get("next").click();
  await second;
  check(
    !get("attempt").textContent && !get("feedback").textContent && !answer.value,
    "Stale correction",
  );
  check(document.activeElement === get("question") && get("response").hidden, "Lesson expected");
  check(
    get("working").hidden && !sketch.querySelector("polyline") && !get("preview").firstChild,
    "Stale working",
  );
  const followUp = settled();
  get("question").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
  check(get("next").disabled, "Lesson keyboard continuation missing");
  await followUp;
  check(document.activeElement === answer && !get("response").hidden, "Lesson check missing");
}

async function checkUpload() {
  const {
    document,
    Event,
    KeyboardEvent,
    DataTransfer,
    File,
    Response,
    ReadableStream,
    TextEncoder,
    MutationObserver,
  } = globalThis;
  const get = (id) => document.getElementById(id);
  const check = (ok, message) => {
    if (!ok) throw new Error(message);
  };
  function visible(id) {
    return new Promise((resolve) => {
      if (!get(id).hidden) return resolve();
      const observer = new MutationObserver(() => {
        if (get(id).hidden) return;
        observer.disconnect();
        resolve();
      });
      observer.observe(get(id), { attributes: true });
    });
  }
  let send;
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push([url, options.body]);
    if (url === "/api/upload/course")
      return new Response(
        new ReadableStream({
          start(controller) {
            send = (event) => {
              controller.enqueue(new TextEncoder().encode(JSON.stringify(event) + "\n"));
              if (event.done || event.error) controller.close();
            };
          },
        }),
      );
    if (url === "/api/course/example")
      return Response.json({}, { headers: { "X-Vanilla-Course": "synthetic" } });
    if (url === "/api/course/activity")
      return Response.json({ kind: "text", prompt: "Your first lesson." });
    throw new Error("Unexpected request");
  };
  let listening = false;
  globalThis.SpeechRecognition = class {
    processLocally = false;
    start() {
      listening = this.processLocally;
    }
    abort() {
      listening = false;
    }
  };
  get("welcome").click();
  check(document.activeElement === get("intro") && !get("settings").hidden, "Introduction missing");
  for (const modifier of [{ shiftKey: true }, { isComposing: true }, { repeat: true }]) {
    get("intro").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ...modifier }));
    check(get("upload").hidden && !requests.length, "Introduction skipped while editing");
  }
  get("intro").parentElement.querySelector(".mic").click();
  check(listening, "Local microphone unavailable");
  get("intro").value = "Prefer short explanations";
  get("continue").click();
  check(!listening, "Microphone still active during upload");
  check(document.activeElement === get("files") && get("approval").hidden, "File target missing");
  const batch = new DataTransfer();
  for (let i = 0; i < 60; i++)
    batch.items.add(
      new File(["sample"], "Lecture " + i + " with a long title for a narrow screen.pdf"),
    );
  get("files").files = batch.files;
  get("files").dispatchEvent(new Event("change"));
  check(
    get("files-listed").children.length === 3 &&
      get("file-count").textContent.includes("60 files") &&
      !get("selection-list").open,
    "Show a compact selection",
  );
  get("selection-list").open = true;
  await new Promise((resolve) =>
    get("selection-list").addEventListener("toggle", resolve, { once: true }),
  );
  check(get("file-names").children.length === 60, "Missing file names");
  const files = new DataTransfer();
  files.items.add(new File(["sample"], "course.zip"));
  get("files").files = files.files;
  get("files").dispatchEvent(new Event("change"));
  check(!requests.length && !get("walkthrough"), "Started before consent or included sample");
  check(
    !get("vision").checked && get("files-listed").textContent.includes("ZIP"),
    "Archive or consent missing",
  );
  check(
    get("starters").querySelectorAll("li").length === 3 && get("waiting").hidden,
    "Missing prompts or early guide",
  );
  const begin = () => get("course").requestSubmit();
  begin();
  check(
    requests[0][1].get("profile") === "Prefer short explanations" &&
      requests[0][1].get("automatic") === "yes" &&
      !requests[0][1].has("vision") &&
      !get("review") &&
      get("vision-choice").textContent.trim().replace(/\s+/g, " ") ===
        "Read scans and diagrams. Send full PDFs to OpenAI. (optional)" &&
      get("approval").children.length === 2,
    "Wrong permissions",
  );
  check(
    !get("upload-guide").hidden &&
      get("settings").open &&
      get("progress").classList.contains("spinning"),
    "Preparation guide missing",
  );
  check(document.activeElement !== get("note"), "Opened the keyboard without a gesture");
  const suggestions = get("upload-guide").querySelectorAll("button");
  suggestions[0].click();
  check(
    get("note").value === suggestions[0].textContent.trim() &&
      document.activeElement === get("note"),
    "Cannot try a request",
  );
  get("note").value = "My own idea";
  get("note").dispatchEvent(new Event("input"));
  suggestions[1].click();
  check(
    get("note").value === "My own idea" && requests.length === 1,
    "Example overwrote a draft or made a call",
  );
  get("note").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
  check(!get("sound-tip").hidden, "Sound tip missing after sending a request");
  send({ error: "Upload cancelled." });
  await visible("retry-actions");
  check(
    !document.querySelector("[data-tour]") &&
      !get("progress").classList.contains("spinning") &&
      requests.length === 1,
    "Cancellation lost",
  );
  get("change-files").click();
  begin();
  check(!get("request-tip").hidden && get("sound-tip").hidden, "Two tips at once");
  get("guide-next").click();
  check(
    get("request-tip").hidden && !get("sound-tip").hidden && get("settings").open,
    "Sound switch missing",
  );
  get("guide-next").click();
  check(!document.querySelector("[data-tour]"), "Spotlight left in place");
  send({ progress: "read", completed: 1, total: 2 });
  send({ overview: ["Signals", "Vectors"] });
  await visible("outline");
  check(
    get("overview").textContent === "Signals and Vectors" &&
      get("upload-guide").hidden &&
      get("progress").textContent.includes("1 of 2"),
    "No real progress",
  );
  send({ step: "items" });
  send({ error: "Try again." });
  await visible("retry-actions");
  check(get("intro").value === "Prefer short explanations", "Failed upload lost introduction");
  check(
    get("course").hidden &&
      get("stopped").textContent.includes("finding key ideas") &&
      get("files").files.length === 1,
    "Error reset the upload",
  );
  get("retry").click();
  check(
    requests.length === 3 &&
      requests[2][1].get("selection") === requests[1][1].get("selection") &&
      get("upload-guide").hidden &&
      get("course").hidden,
    "Lost selection or repeated tour on retry",
  );
  send({ error: "Check the files." });
  await visible("retry-actions");
  get("change-files").click();
  get("vision").click();
  begin();
  check(
    get("outline").hidden && !get("overview").textContent && !get("upload-guide").hidden,
    "Stale topics on retry",
  );
  check(requests.length === 4 && requests[3][1].get("vision") === "yes", "Opt-in missing");
  send({
    done: true,
    unchecked: 1,
    warnings: ["One part could not be mapped.", "No matching passage on page 2 of <img>.pdf"],
  });
  await visible("refresh");
  check(
    !get("details").hidden &&
      !get("details").open &&
      get("notices").children.length === 2 &&
      get("progress").textContent === "One page has no matching study material." &&
      get("notices").textContent.includes("page 2 of <img>.pdf") &&
      !get("notices").querySelector("img"),
    "Missing upload notes",
  );
  check(
    get("waiting").hidden &&
      !get("progress").classList.contains("spinning") &&
      !get("settings").open,
    "Preparation continued after save",
  );
  check(
    !get("intro").value && requests.length === 4 && !get("review"),
    "Stale introduction, confirmation or extra call",
  );
  const ready = new Promise((resolve) => {
    const observer = new MutationObserver(() => {
      if (get("next").disabled) return;
      observer.disconnect();
      resolve();
    });
    observer.observe(get("next"), { attributes: true });
  });
  get("refresh").click();
  await ready;
  check(
    requests.length === 6 &&
      requests[4][0] === "/api/course/example" &&
      requests[5][0] === "/api/course/activity" &&
      JSON.parse(requests[5][1]).instruction === "My own idea" &&
      !get("examples").hidden &&
      get("question").textContent === "Your first lesson.",
    "Wrong course handoff or lost tutor instruction",
  );
}

// Only this test process has these checks. Use / to try the sample by hand.
function checkPage(page, check) {
  const script = `<output>Pending</output><script type="module">
    const result = document.querySelector("output");
    try { await (${check})(); result.textContent = "PASS"; }
    catch (error) { result.textContent = "FAIL " + error.message; }
    </script>`;
  return page.replace("</body>", () => script + "</body>");
}
app.get("/check", async (c) =>
  c.html(checkPage(await (await app.request("/")).text(), checkCourse)),
);
app.get("/check-upload", async (c) =>
  c.html(checkPage((await coursePage("new", true)).toString(), checkUpload)),
);
serve(
  { fetch: app.fetch, hostname: "127.0.0.1", port: Number(env.WEB_PORT ?? 3000) },
  ({ port }) => {
    globalThis.console.log("Vanilla · synthetic geometry course at http://127.0.0.1:" + port);
  },
);
