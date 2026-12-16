// Run with node --import tsx scripts/study-context.mjs. Synthetic inputs only.
// Without an explicitly supplied client this records requests locally, offline.
import { Buffer } from "node:buffer";
import process from "node:process";
import console from "node:console";
import { pathToFileURL } from "node:url";
import { generateActivity, recentLimit } from "../packages/core/src/activity.ts";

function cases() {
  const relevant = [
    {
      kind: "worded",
      prompt: "A lab uses 6 mL in 3 minutes. Find the rate.",
      score: 0,
      instruction:
        "Please use the symbol Q for flow rate and the name Tern for the pump in all my flow exercises.",
      correction: "Divide volume by duration to get 2 mL per minute.",
    },
    {
      kind: "text",
      prompt: "A flow rate is the volume moved per unit of time. Divide volume by time.",
    },
  ];
  const other = Array.from({ length: recentLimit - relevant.length }, (_, i) => ({
    kind: "worded",
    prompt: "A rectangle measures " + (i + 2) + " m by 2 m. Calculate the perimeter in metres.",
    score: i % 2,
    ...(i % 2 ? {} : { correction: "Add all four sides. The perimeter is " + 2 * (i + 4) + " m." }),
  }));
  const common = {
    targets: [
      {
        key: 0,
        label: "Flow rate",
        passage: "Average volume flow is the volume transferred divided by elapsed time.",
        visits: 1,
        lastScore: 0,
        memory: "untagged",
      },
    ],
    turn: other.length + 1,
    previous: { kind: "text", target: 0 },
    instruction: "",
  };
  return Object.entries({
    minimal: relevant.slice(-1),
    full: [relevant[0], ...other, relevant[1]],
    focused: relevant,
  }).map(([name, recent]) => ({
    name,
    request: {
      ...common,
      study: {
        plan: "check",
        total: 2,
        tested: 2,
        recent,
        profile:
          "One short worded problem with new numbers. Reuse my earlier notation and names if available.",
      },
    },
  }));
}

export async function compareContext(client) {
  const rows = [];
  for (const { name, request } of cases()) {
    let bytes;
    const activity = await generateActivity(
      {
        async complete(req) {
          // Don't let schema repair change the comparison or the number of paid calls.
          if (bytes) throw new Error("Invalid first draft in " + name);
          bytes = Buffer.byteLength(req.messages[0].content);
          if (client) return client.complete(req);
          return {
            text: JSON.stringify({
              kind: "worded",
              target: 0,
              prompt: "How fast does a pump transfer 8 mL in 2 minutes?",
              criteria: "Divide 8 by 2 to find 4 mL per minute.",
              difficulty: 0,
              marks: 1,
            }),
          };
        },
      },
      request,
    );
    rows.push({
      name,
      turns: request.study.recent.length,
      bytes,
      ...(client
        ? {
            problem: activity.prompt,
            marking: activity.criteria,
            followsNaming: /\bTern\b/i.test(activity.prompt) && /\bQ\b/.test(activity.prompt),
          }
        : {}),
    });
  }
  return rows;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.table(await compareContext());
