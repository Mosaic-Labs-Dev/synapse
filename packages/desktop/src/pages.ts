// Answers the window's vanilla://app/ requests. The settings page is rendered
// here in the main process, because only the main process knows whether a key
// is saved; every other page comes from the core process.

import { settingsPage } from "@vanilla/web/settings-page";
import { settingsView, type SettingsDeps } from "./ipc.js";
import { FIRST_OPEN_PATH, SETTINGS_PATH } from "./navigation.js";

export async function answerPage(
  request: Request,
  settings: SettingsDeps,
  core: (request: Request) => Promise<Response>,
): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname !== SETTINGS_PATH) return core(request);
  if (request.method !== "GET") return new Response("Method not allowed.", { status: 405 });
  try {
    const view = await settingsView(settings);
    // The first key leads on to the first-open screen, then the course.
    const page = await settingsPage(view, { afterFirstKey: FIRST_OPEN_PATH });
    return new Response(String(page), {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "content-security-policy": "frame-ancestors 'none'",
      },
    });
  } catch {
    return new Response("Could not read the settings.", { status: 500 });
  }
}
