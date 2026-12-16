// Run explicitly with Electron after the workspace build. This process
// exercises the real window and renderer with a synthetic backend transport.
import { app } from "electron";
import assert from "node:assert/strict";
import { setTimeout as pause } from "node:timers/promises";
import { fileURLToPath, URL } from "node:url";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launch } from "../host.mjs";
app.setPath("userData", mkdtempSync(join(tmpdir(), "vanilla-window-")));
app.disableHardwareAcceleration();
app.once("browser-window-created", (_, win) => {
  const wc = win.webContents;
  wc.on("did-fail-load", (_e, c, d) => globalThis.console.log("load failed", c, d));
  wc.on("console-message", (_, msg) =>
    globalThis.console.log("renderer", msg.message?.slice(0, 128)),
  );
  wc.once("did-finish-load", async () => {
    try {
      const xp = (exp) => wc.executeJavaScript(exp);
      const wait = async (exp) => {
        for (let i = 0; i < 180; i++) {
          if (await xp(exp)) return;
          await pause(80);
        }
        throw Error(exp + " timed out, saw " + (await xp("document.body.innerText")).slice(0, 180));
      };
      const loc = wc.getURL();
      const prefs = wc.getLastWebPreferences();
      assert(prefs.sandbox && prefs.contextIsolation && !prefs.nodeIntegration && !prefs.devTools);
      assert.equal(await xp("typeof process + '/' + typeof require"), "undefined/undefined");
      assert.equal((await globalThis.fetch(loc)).status, 403);
      globalThis.console.log("sandbox, no globals, direct HTTP blocked");
      await wait("!document.getElementById('intro').closest('#about').hidden");
      await xp(
        'document.getElementById("intro").value="Keep it short";document.getElementById("continue").click()',
      );
      await xp(
        '(()=>{const files=document.querySelector("#files");const dt=new DataTransfer();dt.items.add(new File(["An odd integer has remainder one after division by two."],"notes.txt"));files.files=dt.files;files.dispatchEvent(new Event("change")); document.querySelector("#course").requestSubmit()})()',
      );
      for (const phrase of ["Check how", "Check the inferred"]) {
        await wait(
          '!document.querySelector("#review").hidden && document.querySelector("#review-title").textContent.includes("' +
            phrase +
            '")',
        );
        await xp('document.querySelector("#review").requestSubmit()');
      }
      await wait('!document.querySelector("#refresh").hidden');
      await xp(
        'document.querySelector("#refresh").click();document.querySelector("#next").click()',
      );
      await wait('document.querySelector("#question").textContent.includes("pairs")');
      await xp('document.querySelector("#next").click()');
      await wait('document.querySelector("#question").textContent.includes("remainder")');
      await xp(
        'document.querySelector("#answer").value="1";document.querySelector("#next").click()',
      );
      await wait('document.querySelector("#verdict").textContent.includes("✓")');
      assert(!(await xp("document.body.innerText")).includes("fake-test"));
      globalThis.console.log(
        "DESKTOP PASS synthetic file, teaching, check, mark in real Electron with stub transport",
      );
      win.close();
    } catch (err) {
      globalThis.console.error(err);
      app.exit(2);
    }
  });
});
launch(fileURLToPath(new URL("./provider.mjs", import.meta.url)));
