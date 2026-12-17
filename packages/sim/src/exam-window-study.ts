// node --conditions=development --import tsx packages/sim/src/exam-window-study.ts
import { loadTunables, settingsFromTunables } from "@vanilla/core";
import { compareExamWindows } from "./exam-windows.js";

const settings = settingsFromTunables(await loadTunables());
for (const row of compareExamWindows(settings)) console.log(JSON.stringify(row));
