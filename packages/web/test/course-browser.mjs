// Run from the repository root with Node and tsx. See ../COURSE.md.
// The sample server has no upload writer, filesystem store, key or live provider.
import { serve } from "@hono/node-server";
import { geometryProvider } from "./geometry-practice.mjs";
import { env, argv } from "node:process";
import {
  emptyMap,
  emptyStudentData,
  openDatabase,
  extractMap,
  loadTunables,
  MemoryStore,
} from "@vanilla/core";
import { geometryCourse } from "../../core/test/fixtures/geometry/course.ts";
import { createApp } from "../src/app.ts";

const store = new MemoryStore();
const { documents, llm } = geometryCourse();
const map = await extractMap(llm, documents, emptyMap(), { embedder: null });
await store.save({ ...emptyStudentData("dev"), map });
const demo = argv.includes("--practice");
const db = demo ? openDatabase(":memory:") : null;
const app = createApp({
  store,
  llm: demo ? geometryProvider() : null,
  tunables: await loadTunables(),
  ...(db ? { practiceDb: () => db } : {}),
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
  check(!get("quote").textContent, "Early passage");
  enter();
  check(!get("next").disabled && document.activeElement === answer, "Blank submission");
  const top = get("question").getBoundingClientRect().top;
  answer.value = "My answer <b>10</b>\n" + "Multiply the side lengths. ".repeat(20);
  answer.dispatchEvent(new Event("input"));
  check(get("question").getBoundingClientRect().top === top, "Moving prompt");
  check(document.documentElement.scrollWidth <= globalThis.innerWidth, "Page overflow");
  const first = settled();
  enter();
  await first;
  check(
    get("attempt").textContent === answer.value && !get("attempt").children.length,
    "Lost answer or parsed HTML",
  );
  check(get("quote").textContent.includes("length times its width"), "Wrong passage");
  check(get("citation").textContent === "L1.pdf · p. 2", "Wrong page");
  const second = settled();
  get("next").click();
  await second;
  check(get("question").textContent.includes("cuboid"), "Second prompt missing");
  check(
    !get("attempt").textContent && !get("quote").textContent && !answer.value,
    "Stale comparison",
  );
  check(document.activeElement === answer, "Focus lost");
}

// Only this test process has a /check route. Use / to try the same application by hand.
app.get("/check", async (c) => {
  const page = await (await app.request("/")).text();
  const script = `<output>Pending</output><script type="module">
    const result = document.querySelector("output");
    try { await (${checkCourse})(); result.textContent = "PASS"; }
    catch (error) { result.textContent = "FAIL " + error.message; }
    </script>`;
  return c.html(page.replace("</body>", () => script + "</body>"));
});
serve(
  { fetch: app.fetch, hostname: "127.0.0.1", port: Number(env.WEB_PORT ?? 3000) },
  ({ port }) => {
    globalThis.console.log("Vanilla · synthetic geometry course at http://127.0.0.1:" + port);
  },
);
