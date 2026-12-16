// The renderer only receives the study page. No preload, Node bridge or
// persistent browser session. The utility process owns SQLite and model I/O.
import { app, BrowserWindow, dialog, utilityProcess } from "electron";
import { URL, fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import process from "node:process";

app.setName("Vanilla");

const web = fileURLToPath(new URL("../../packages/web/", import.meta.url));
let win;
let service;
let closing = false;

function stop() {
  if (closing) return;
  closing = true;
  service?.kill();
}

function failed(reason) {
  if (closing) return;
  stop();
  dialog.showErrorBox(
    "Vanilla",
    reason?.storageError ??
      "Could not open local study. Check the installation, .env and course folder.",
  );
  app.exit(1);
}

async function open(port, secret) {
  if (!Number.isInteger(port) || port <= 0) return failed();
  const origin = "http://127.0.0.1:" + port;
  win = new BrowserWindow({
    title: "Vanilla",
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      partition: "vanilla-" + randomUUID(),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      devTools: false,
    },
  });
  win.setMenu(null);
  const view = win.webContents;
  const session = view.session;
  session.setPermissionRequestHandler((_contents, _permission, reply) => reply(false));
  session.setPermissionCheckHandler(() => false);
  session.on("will-download", (event) => event.preventDefault());
  view.setWindowOpenHandler(() => ({ action: "deny" }));
  view.on("will-navigate", (event, url) => {
    if ((event.url ?? url) !== origin + "/") event.preventDefault();
  });
  view.on("will-redirect", (event) => event.preventDefault());
  view.on("render-process-gone", failed);
  session.webRequest.onBeforeRequest(({ url }, reply) => {
    reply({
      cancel:
        !url.startsWith(origin + "/") &&
        !url.startsWith("data:") &&
        !url.startsWith("blob:" + origin + "/"),
    });
  });
  session.webRequest.onBeforeSendHeaders(({ url, requestHeaders }, reply) => {
    if (!url.startsWith(origin + "/")) return reply({ cancel: true });
    reply({ requestHeaders: { ...requestHeaders, "X-Vanilla-Instance": secret } });
  });
  win.on("closed", () => app.quit());
  await win.loadURL(origin + "/");
  if (!closing) win.show();
}

export function launch(worker) {
  if (!app.requestSingleInstanceLock()) app.quit();
  else {
    app.on("second-instance", () => {
      if (win && !win.isDestroyed()) {
        if (win.isMinimized()) win.restore();
        win.focus();
      }
    });
    app.on("before-quit", stop);
    app
      .whenReady()
      .then(() => {
        const secret = randomUUID();
        const env = { ...process.env };
        // The service reads only the chosen file. Keep inherited API endpoints
        // from redirecting a local key to another address.
        for (const name of Object.keys(env)) {
          if (/^(OPENAI_|ANTHROPIC_|SYNAPSE_|NODE_OPTIONS$)/i.test(name)) delete env[name];
        }
        service = utilityProcess.fork(worker, [], { cwd: web, env, serviceName: "Vanilla study" });
        service.once("exit", failed);
        service.once("message", (message) => {
          if (closing) return;
          if (message.storageError) return failed(message);
          if (message.legacy) {
            dialog.showMessageBoxSync({
              type: "info",
              title: "Vanilla",
              message: "Resuming from packages/web/.data in this application folder.",
              detail:
                "Keep this folder. Before replacing the app, close both launchers and follow the transfer instructions in scripts/desktop/README.md.",
            });
          }
          if (!closing) open(message.port, secret).catch(failed);
        });
        service.postMessage({ secret, userData: app.getPath("userData") });
      })
      .catch(failed);
  }
}
