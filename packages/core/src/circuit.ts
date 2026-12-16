import { z } from "zod";

const kind = z.enum([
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
  "ground",
  "op-amp",
  "npn",
  "pnp",
]);
const pin = z.tuple([z.int(), z.int()]);
type Pin = z.infer<typeof pin>;
type Part = { kind: z.infer<typeof kind>; pins: Pin[] };

// Three-terminal devices occupy a square. Fixed pin roles also determine
// polarity, so the renderer never infers it from an annotation.
function validPins({ kind, pins }: Part) {
  const [a, b, c] = pins;
  if (kind === "ground") return pins.length === 1;
  if (!a || !b) return false;
  const [x, y] = a;
  if (kind === "op-amp")
    return !!c && b[0] === x && b[1] - y === 2 && c[0] - x === 2 && c[1] - y === 1;
  if (kind === "npn" || kind === "pnp")
    return b[0] - x === 2 && b[1] - y === -1 && c?.[0] === b[0] && c[1] - y === 1;
  return pins.length === 2 && (x === b[0]) !== (y === b[1]);
}

function footprint({ kind, pins }: Part) {
  const xs = pins.map(([x]) => x);
  const ys = pins.map(([, y]) => y);
  return {
    kind,
    pins,
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  };
}
type Footprint = ReturnType<typeof footprint>;

// Touching a wire makes a junction. Crossing two bare wires does not.
// Never draw another part through a symbol or cover one line with another.
function overlaps(a: Footprint, b: Footprint) {
  const x = Math.max(a.left, b.left);
  const y = Math.max(a.top, b.top);
  const right = Math.min(a.right, b.right);
  const bottom = Math.min(a.bottom, b.bottom);
  if (x > right || y > bottom) return false;
  if (a.kind === "ground" && b.kind === "ground") return true;
  if (
    (a.kind === "ground" || b.kind === "ground") &&
    y < Math.max(a.bottom, b.bottom) &&
    a.left === a.right &&
    b.left === b.right
  )
    return true;
  if (x < right || y < bottom) {
    // Bare feedback wires may follow a device edge. A symbol on such a
    // wire would obscure the amplifier inputs or transistor leads.
    if (x === right && (a.right === b.left || b.right === a.left)) {
      const vertical = [a, b].filter((part) => part.left === part.right);
      return vertical.length === 2 || vertical.some((part) => part.kind !== "wire");
    }
    return true;
  }
  return [a, b].some(
    (part) => part.kind !== "wire" && !part.pins.some(([px, py]) => px === x && py === y),
  );
}

export function circuitVisual(text: z.ZodType<string>) {
  const component = z
    .strictObject({
      kind,
      pins: z.array(pin).min(1).max(3),
      label: text.optional(),
    })
    .refine(validPins, "Use the specified pin order and geometry");
  return z.strictObject({
    type: z.literal("circuit"),
    alt: text,
    components: z
      .array(component)
      .nonempty()
      .refine((parts) => {
        const boxes = parts.map(footprint);
        return !boxes.some((a, i) => boxes.some((b, j) => j < i && overlaps(a, b)));
      }, "Separate components and join them at their pins"),
  });
}

export const CIRCUIT_INSTRUCTIONS = `For schematics use visual {type:"circuit",alt:string,components:[{kind,pins:[[x,y],...],label?:string}]}.
Use compact integer coordinates, x right, y down. Give short plain labels with values and units.
Describe connections, polarity and values in alt. Use the following kinds and pin order.
Two distinct pins on one row or column: wire, resistor, capacitor, inductor, diode (anode first),
battery or voltage (+ first), current (arrow from first to second), switch-open, switch-closed.
ground: one pin with space below. op-amp: [[x,y],[x,y+2],[x+2,y+1]] (−,+,out).
npn or pnp: [[x,y],[x+2,y-1],[x+2,y+1]] (base,collector,emitter).
Use actual numbers. Split bends into wires. Pins touching wires or other pins connect.
Wire crossings without pins are separate. Never overlap lines or cross symbols.
Check return paths, pin order, values and consistency with the prompt. Video reveals parts in order.`;
