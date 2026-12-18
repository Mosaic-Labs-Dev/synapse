// Electron main process for the standalone desktop app (ADR-0075, ADR-0064).
//
// A thin platform adapter: it owns the window, keeps the API key (#186) and
// checks for updates on open. The shared core and screens run in a utility
// process (core-host.ts); the window is sandboxed and reaches the host only
// through the channels in ipc.ts.

import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  app,
  autoUpdater,
  BrowserWindow,
  dialog,
  ipcMain,
  net,
  protocol,
  safeStorage,
  session,
  shell,
  utilityProcess,
} from "electron";
import { loadTunables } from "@vanilla/core";
import { CoreBridge, type RequestMessage } from "./bridge.js";
import { hostHandlers, registerIpc } from "./ipc.js";
import { KeyStore } from "./key-store.js";
import { ModelSettings, modelSettingsFile } from "./model-settings.js";
import { APP_HOME, APP_SCHEME, externalUrl, isAppUrl } from "./navigation.js";
import { secretFile } from "./secret-file.js";
import { checkForNewerRelease, updateCheckTimeout, updateOnLaunch } from "./update-check.js";

const here = (file: string) => fileURLToPath(new URL(file, import.meta.url));

protocol.registerSchemesAsPrivileged([
  { scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);
app.enableSandbox();

// Don't await this at the top level: in an ES module entry, Electron fires
// "ready" only after the entry has finished evaluating, so it would never resolve.
app
  .whenReady()
  .then(start)
  .catch((error: unknown) => {
    console.error(error);
    app.quit();
  });

async function start(): Promise<void> {
  // Deny every permission request (camera, notifications, ...): the pages need none.
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) =>
    callback(false),
  );

  const core = utilityProcess.fork(here("./core-host.js"), [], {
    serviceName: "Vanilla core",
    stdio: "inherit",
  });
  const bridge = new CoreBridge({
    postMessage: (message: RequestMessage) => core.postMessage(message),
  });
  core.on("message", (data) => bridge.handleMessage(data));
  core.on("exit", (code) => bridge.stop(`exit code ${code}`));
  protocol.handle(APP_SCHEME, (request) => bridge.fetch(request));

  const keys = new KeyStore(
    safeStorage,
    secretFile(join(app.getPath("userData"), "api-key.bin")),
    process.platform,
  );
  registerIpc(
    ipcMain,
    hostHandlers(keys, (message) => console.warn(message), {
      settings: new ModelSettings(
        modelSettingsFile(join(app.getPath("userData"), "model-settings.json")),
      ),
      // The key goes only to the chosen provider's list endpoint.
      fetch: (url, init) => net.fetch(url, init),
    }),
  );

  app.on("web-contents-created", (_event, contents) => {
    contents.on("will-navigate", (event, url) => {
      if (!isAppUrl(url)) event.preventDefault();
    });
    contents.on("will-attach-webview", (event) => event.preventDefault());
    contents.setWindowOpenHandler(({ url }) => {
      const link = externalUrl(url);
      if (link) void shell.openExternal(link);
      return { action: "deny" };
    });
  });

  const window = new BrowserWindow({
    title: "Vanilla",
    webPreferences: {
      preload: here("./preload.cjs"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });
  void window.loadURL(APP_HOME);

  app.on("window-all-closed", () => {
    core.kill();
    app.quit();
  });

  // Update on open: runs in the background once the window is up.
  const tunables = await loadTunables();
  const ask = async (message: string, accept: string): Promise<boolean> => {
    const options = {
      type: "info" as const,
      message,
      buttons: [accept, "Later"],
      defaultId: 0,
      cancelId: 1,
    };
    const { response } = window.isDestroyed()
      ? await dialog.showMessageBox(options)
      : await dialog.showMessageBox(window, options);
    return response === 0;
  };
  void updateOnLaunch({
    platform: process.platform,
    arch: process.arch,
    isPackaged: app.isPackaged,
    check: () =>
      checkForNewerRelease({
        currentVersion: app.getVersion(),
        isOnline: () => net.isOnline(),
        fetch: (input, init) => net.fetch(input instanceof URL ? input.href : input, init),
        timeoutMs: updateCheckTimeout(tunables),
      }),
    native: autoUpdater,
    prompts: {
      offerRestart: (version) =>
        ask(`Vanilla ${version} is ready. Restart to finish updating?`, "Restart now"),
      announce: (version) =>
        ask(`A new version of Vanilla (${version}) is out.`, "See the release"),
    },
    openExternal: (url) => shell.openExternal(url),
    log: (message) => console.log(message),
  });
}
