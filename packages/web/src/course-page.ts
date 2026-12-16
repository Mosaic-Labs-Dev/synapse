import { readFileSync } from "node:fs";
import type { Hono } from "hono";
import { html, raw } from "hono/html";
import { courseView } from "@synapse/ui/course";
import { uploadPanel } from "./upload-panel.js";
import { pageTheme } from "./page-theme.js";

export function mountCourseAssets(app: Hono) {
  app.get("/figure.mjs", (c) =>
    c.body(courseView.figure, 200, { "Content-Type": "text/javascript; charset=utf-8" }),
  );
  app.get("/course.mjs", (c) =>
    c.body(courseView.module, 200, { "Content-Type": "text/javascript; charset=utf-8" }),
  );
  app.get("/course.mp3", (c) =>
    c.body(readFileSync(courseView.sound), 200, { "Content-Type": "audio/mpeg" }),
  );
  // Serve the repository reference in the checkout. No adaptation is shipped.
  app.get("/course.jpg", (c) => {
    try {
      const file = new URL("../../../docs/design/images/logo.jpg", import.meta.url);
      return c.body(readFileSync(file), 200, { "Content-Type": "image/jpeg" });
    } catch {
      return c.notFound();
    }
  });
}

export function coursePage(
  state: "new" | "saved" | "offline" | "unavailable",
  practice = false,
  scriptedDemo = false,
) {
  return html`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Vanilla</title>
        ${pageTheme()}
        <style>
          ${raw(courseView.css)}
        </style>
      </head>
      <body>
        <main data-course=${state}>
          ${raw(courseView.html)} ${state === "new" ? uploadPanel() : ""}
          <p id="loading" class="sheet quiet" role="status">
            Opening Vanilla… <a href="/">Retry</a>
            <noscript>Enable JavaScript to study.</noscript>
          </p>
        </main>
        <script type="module">
          import { mountCourse } from "/course.mjs";
          let snapshot;
          async function post(action, data) {
            const response = await fetch("/api/course/" + action, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                ...(snapshot ? { "X-Vanilla-Course": snapshot } : {}),
              },
              body: JSON.stringify(data),
            });
            if (response.status === 409) return { changed: true };
            if (response.status === 503 && response.headers.get("X-Vanilla-Recovery") === "1")
              return { recovery: await response.text() };
            if (!response.ok) throw new Error("Course unavailable");
            if (action === "example") {
              const current = response.headers.get("X-Vanilla-Course");
              if (snapshot && snapshot !== current) return { changed: true };
              snapshot = current;
            }
            return response.json();
          }
          mountCourse(document.querySelector("[data-course]"), {
            logo: "/course.jpg",
            audio: new Audio("/course.mp3"),
            soundEnabled() {
              try {
                return sessionStorage.getItem("vanilla.sound") !== "off";
              } catch {
                return true;
              }
            },
            setSoundEnabled(enabled) {
              try {
                sessionStorage.setItem("vanilla.sound", enabled ? "on" : "off");
              } catch {
                /* Playback is still controllable on this page. */
              }
            },
            demo: ${scriptedDemo ? "true" : "false"},
            ...(${practice ? "true" : "false"}
              ? {
                  async activity(instruction, continuation) {
                    if (!snapshot) {
                      const first = await post("example", {});
                      if (first.changed || !snapshot) return { changed: true };
                    }
                    return post("activity", {
                      consent: true,
                      instruction,
                      continuation,
                      ...(this.demo ? {} : { study: true }),
                    });
                  },
                  mark: (token, answer, responseTimeMs) =>
                    post("evaluate", { consent: true, token, answer, responseTimeMs }),
                }
              : {}),
          });
          document.getElementById("loading").hidden = true;
        </script>
      </body>
    </html>`;
}
