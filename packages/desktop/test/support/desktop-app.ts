// The desktop app without Electron: the main process's CoreSupervisor with the
// core process (serveCore) run in this process. Messages between the two are
// structured-cloned, as utilityProcess.postMessage does.

import type { LlmClient } from "@vanilla/core";
import { CoreSupervisor, type CoreChild } from "../../src/core-process.js";
import { serveCore, type CorePort } from "../../src/core-service.js";

export function inProcessCore(dir: string) {
  return (withModel: boolean): CoreChild => {
    const toMain: ((data: unknown) => void)[] = [];
    const toCore: ((event: { data: unknown }) => void)[] = [];
    const port: CorePort = {
      postMessage: (message) => {
        const copy = structuredClone(message);
        queueMicrotask(() => toMain.forEach((listener) => listener(copy)));
      },
      on: (_event, listener) => void toCore.push(listener),
    };
    void serveCore(port, { withModel, dir });
    return {
      postMessage: (message) => {
        const copy = structuredClone(message);
        queueMicrotask(() => toCore.forEach((listener) => listener({ data: copy })));
      },
      on: (event: "message" | "exit", listener: (data: never) => void) => {
        if (event === "message") toMain.push(listener as (data: unknown) => void);
      },
      kill: () => undefined,
    };
  };
}

/** Starts the desktop app on `dir` and returns a fetch for its pages, as the window sends them. */
export function desktopApp(dir: string, llm: LlmClient, withModel = true) {
  const core = new CoreSupervisor(inProcessCore(dir), llm, withModel);
  let snapshot: string | null = null;
  async function post(action: string, body: object = { consent: true }) {
    const response = await core.fetch(
      new Request(`vanilla://app/api/course/${action}`, {
        method: "POST",
        headers: {
          origin: "vanilla://app",
          "content-type": "application/json",
          ...(snapshot ? { "x-vanilla-course": snapshot } : {}),
        },
        body: JSON.stringify(body),
      }),
    );
    if (action === "example") snapshot = response.headers.get("x-vanilla-course");
    return response;
  }
  return { core, post };
}
