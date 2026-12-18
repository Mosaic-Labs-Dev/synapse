// Runs in the sandboxed window before its pages. Exposes window.vanilla with
// the key and settings operations of ipc.ts and nothing else: no Node, no raw ipcRenderer.
// A sandboxed preload can only require "electron", so the channel names are
// repeated here; test/ipc.test.ts checks they match CHANNELS.

// A sandboxed preload is CommonJS, so it needs require.
// eslint-disable-next-line @typescript-eslint/no-require-imports
import electron = require("electron");

electron.contextBridge.exposeInMainWorld("vanilla", {
  key: {
    status: () => electron.ipcRenderer.invoke("vanilla:key-status"),
    save: (key: string) => electron.ipcRenderer.invoke("vanilla:key-save", key),
    remove: () => electron.ipcRenderer.invoke("vanilla:key-remove"),
  },
  settings: {
    get: () => electron.ipcRenderer.invoke("vanilla:settings-get"),
    setProvider: (provider: string) =>
      electron.ipcRenderer.invoke("vanilla:settings-provider", provider),
    setModel: (model: string) => electron.ipcRenderer.invoke("vanilla:settings-model", model),
  },
});
