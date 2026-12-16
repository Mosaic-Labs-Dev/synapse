import { describe, expect, it } from "vitest";
import { Activity, activityText, generateActivity } from "../src/activity.js";
import { CIRCUIT_INSTRUCTIONS, circuitVisual } from "../src/circuit.js";
import { FakeLlm } from "../src/llm/fake-llm.js";

const schema = circuitVisual(activityText);
const resistor = {
  kind: "resistor",
  pins: [
    [0, 0],
    [2, 0],
  ],
  label: "R₁",
};
const wire = {
  kind: "wire",
  pins: [
    [1, -1],
    [1, 1],
  ],
};
const amp = {
  kind: "op-amp",
  pins: [
    [0, 0],
    [0, 2],
    [2, 1],
  ],
};
const transistor = {
  kind: "npn",
  pins: [
    [0, 1],
    [2, 0],
    [2, 2],
  ],
};

function circuit(...components: unknown[]) {
  return { type: "circuit", alt: "A schematic", components };
}

describe("model-generated circuit figures", () => {
  it("retries a copied passage and keeps marking criteria out of alt and labels", async () => {
    const target = {
      key: 0,
      label: "Components",
      passage: "A component can be identified by its circuit symbol.",
      visits: 0,
      memory: "untagged" as const,
    };
    const test = {
      target: 0,
      kind: "worded",
      marks: 1,
      difficulty: 0,
      criteria: "Identify the resistor.",
      prompt: "Name this component.",
      visual: circuit(resistor),
    };
    for (const visual of [
      { ...test.visual, alt: test.criteria },
      circuit({ ...resistor, label: test.criteria }),
    ]) {
      expect(Activity.safeParse({ ...test, visual }).success).toBe(false);
    }
    const copied = circuit({ ...resistor, label: target.passage });
    const llm = new FakeLlm([JSON.stringify({ ...test, visual: copied }), JSON.stringify(test)]);
    const result = await generateActivity(llm, { targets: [target], instruction: "", turn: 1 });
    expect(llm.requests[0]!.system).toContain(CIRCUIT_INSTRUCTIONS);
    expect(llm.requests).toHaveLength(2);
    expect(result).toEqual(test);
  });

  it("accepts every supported symbol and tells the model how to request it", () => {
    for (const part of [
      ...[
        "wire",
        "resistor",
        "capacitor",
        "inductor",
        "diode",
        "battery",
        "voltage",
        "current",
        "switch-open",
        "switch-closed",
      ].map((kind) => ({
        kind,
        pins: [
          [1, 1],
          [1, -1],
        ],
      })),
      { kind: "ground", pins: [[0, 0]] },
      amp,
      transistor,
      { ...transistor, kind: "pnp" },
    ]) {
      expect(CIRCUIT_INSTRUCTIONS).toContain(part.kind);
      expect(schema.parse(circuit(part))).toEqual(circuit(part));
    }
  });

  it("preserves pin order, connections at shared pins and taps on wires", () => {
    const loop = circuit(
      {
        kind: "voltage",
        pins: [
          [0, 0],
          [0, 2],
        ],
        label: "V",
      },
      {
        kind: "wire",
        pins: [
          [0, 0],
          [4, 0],
        ],
        label: "A",
      },
      {
        kind: "resistor",
        pins: [
          [2, 0],
          [2, 2],
        ],
        label: "R₁",
      },
      {
        kind: "capacitor",
        pins: [
          [4, 0],
          [4, 2],
        ],
        label: "C",
      },
      {
        kind: "wire",
        pins: [
          [4, 2],
          [0, 2],
        ],
      },
      { kind: "ground", pins: [[0, 2]] },
    );
    expect(schema.parse(loop)).toEqual(loop);
  });

  it("permits bare wire crossings and feedback leads along a device edge", () => {
    expect(schema.safeParse(circuit(wire, { ...resistor, kind: "wire" })).success).toBe(true);
    const feedback = circuit(
      amp,
      {
        kind: "wire",
        pins: [
          [2, 1],
          [2, -1],
        ],
      },
      {
        kind: "wire",
        pins: [
          [2, -1],
          [0, -1],
        ],
      },
      {
        kind: "wire",
        pins: [
          [0, -1],
          [0, 0],
        ],
      },
    );
    expect(schema.parse(feedback)).toEqual(feedback);
  });

  it("rejects malformed terminals, overlapping symbols and hidden connections", () => {
    for (const data of [
      circuit(),
      circuit({ ...resistor, pins: [] }),
      circuit({ ...resistor, pins: [[0, 0]] }),
      circuit({
        ...resistor,
        pins: [
          [0, 0],
          [0, 0],
        ],
      }),
      circuit({
        ...resistor,
        pins: [
          [0, 0],
          [1, 1],
        ],
      }),
      circuit({
        ...resistor,
        pins: [
          [0, 0],
          [0, 0.5],
        ],
      }),
      circuit({
        ...resistor,
        pins: [
          [0, 0],
          [Infinity, 0],
        ],
      }),
      circuit({
        ...resistor,
        pins: [
          [0, 0],
          [Number.MAX_SAFE_INTEGER + 1, 0],
        ],
      }),
      circuit({ ...resistor, kind: "ground" }),
      circuit({
        ...amp,
        pins: [
          [0, 0],
          [0, 2],
        ],
      }),
      circuit({
        ...transistor,
        pins: [
          [0, 1],
          [2, 2],
          [2, 0],
        ],
      }),
      circuit(wire, resistor),
      circuit(resistor, {
        ...resistor,
        pins: [
          [2, 0],
          [0, 0],
        ],
      }),
      circuit(amp, wire),
      circuit(amp, { kind: "voltage", pins: amp.pins.slice(0, 2) }),
      circuit(wire, { kind: "ground", pins: [[1, 0]] }),
    ])
      expect(schema.safeParse(data).success).toBe(false);
  });

  it("checks every displayed string and refuses extra fields or executable markup", () => {
    for (const text of [
      "",
      "question.pdf",
      "solution: private",
      "<svg onload='bad'/>",
      "https://example.org",
    ]) {
      expect(schema.safeParse({ ...circuit(resistor), alt: text }).success).toBe(false);
      expect(schema.safeParse(circuit({ ...resistor, label: text })).success).toBe(false);
    }
    for (const data of [
      { ...circuit(resistor), paths: [] },
      circuit({ ...resistor, kind: "script" }),
      circuit({ ...resistor, svg: "<script/>" }),
    ])
      expect(schema.safeParse(data).success).toBe(false);
  });
});
