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
}

async function checkUpload() {
  const {
    document,
    Event,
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
    return new Response(null, { status: 204 });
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
  get("intro").parentElement.querySelector(".mic").click();
  check(listening, "Local microphone unavailable");
  get("intro").value = "Prefer short explanations";
  get("continue").click();
  check(!listening, "Microphone still active during upload");
  const files = new DataTransfer();
  files.items.add(new File(["sample"], "course.zip"));
  get("files").files = files.files;
  get("files").dispatchEvent(new Event("change"));
  check(!requests.length && !get("walkthrough"), "Started before consent or included sample");
  check(
    !get("vision").checked && get("files-listed").textContent.includes("ZIP"),
    "Archive or consent missing",
  );
  const begin = () => get("course").requestSubmit();
  begin();
  check(
    requests[0][1].get("profile") === "Prefer short explanations" && !requests[0][1].has("vision"),
    "Wrong permissions",
  );
  send({ review: "cancel", topics: ["Topic"] });
  await visible("review");
  get("cancel").click();
  send({ error: "Upload cancelled." });
  await visible("course");
  check(requests[1][1] === "null", "Cancellation lost");
  begin();
  send({ error: "Try again." });
  await visible("course");
  check(get("intro").value === "Prefer short explanations", "Failed upload lost introduction");
  get("vision").click();
  begin();
  check(requests.length === 4 && requests[3][1].get("vision") === "yes", "Opt-in missing");
  send({ review: "confirm", topics: ["Topic"] });
  await visible("review");
  get("review").requestSubmit();
  await Promise.resolve();
  check(requests[4][1] === "true", "Confirmation not sent");
  send({ done: true, warnings: [] });
  await visible("refresh");
  check(!get("intro").value && requests.length === 5, "Stale introduction or extra call");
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
