// SVG units at the supporting text size. Reserve a margin for labels on each side.
const em = 16;
const width = 18 * em;
const height = 9 * em;
const margin = 3 * em;

function projection({ type, paths }) {
  const plot = type === "plot";
  let left = plot ? 0 : Infinity;
  let bottom = left;
  let right = -left;
  let top = right;
  for (const { points } of paths) {
    for (const [x, y] of points) {
      left = Math.min(left, x);
      right = Math.max(right, x);
      bottom = Math.min(bottom, y);
      top = Math.max(top, y);
    }
  }

  // Opposite finite extremes can overflow on subtraction. Halve only in that
  // case. Shape axes must use the same divisor to preserve proportions.
  const wideX = !Number.isFinite(right - left);
  const wideY = !Number.isFinite(top - bottom);
  const ux = wideX || (!plot && wideY) ? 2 : 1;
  const uy = wideY || (!plot && wideX) ? 2 : 1;
  const dx = right / ux - left / ux;
  const dy = top / uy - bottom / uy;

  // Scale plots independently. For a shape, fit the longer dimension first.
  const w = plot ? width : Math.min(width, (dx / dy) * height);
  const h = plot ? height : Math.min(height, (dy / dx) * width);
  const x = (v) => width / 2 + (dx ? ((v / ux - left / ux) / dx - 0.5) * w : 0);
  const y = (v) => height / 2 - (dy ? ((v / uy - bottom / uy) / dy - 0.5) * h : 0);
  return { x, y, left, right, bottom, top };
}

// A segment and a label box overlap only if their projections intersect on
// both axes and on the segment normal (the separating axis theorem).
function crosses([x1, y1], [x2, y2], x, y, half) {
  if (Math.max(x1, x2) < x - half || Math.min(x1, x2) > x + half) return false;
  if (Math.max(y1, y2) < y - em / 2 || Math.min(y1, y2) > y + em / 2) return false;
  const dx = x2 - x1;
  const dy = y2 - y1;
  return Math.abs(dx * (y - y1) - dy * (x - x1)) <= (Math.abs(dx) * em) / 2 + Math.abs(dy) * half;
}

function element(parent, name, attributes) {
  const node = parent.ownerDocument.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  parent.append(node);
  return node;
}

function placeLabels(svg, segments, key, frame = {}) {
  const { w = width, h = height, edge = margin, occupied = [] } = frame;
  // Try each candidate with the measured text. Fall back to a numbered key
  // below the drawing so a long caption can wrap instead of clipping.
  return function label(text, positions, step) {
    const node = element(svg, "text", {});
    if (step !== undefined) {
      node.setAttribute("class", "figure-caption");
      node.style.setProperty("--step", step);
    }
    function place(value) {
      node.textContent = value;
      const half = node.getComputedTextLength() / 2 + em / 4;
      for (const [cx, cy] of positions(half)) {
        if (cx - half < -edge || cx + half > w + edge) continue;
        if (cy - em / 2 < -edge || cy + em / 2 > h + edge) continue;
        if (
          occupied.some(
            (p) => Math.abs(p.cx - cx) < p.half + half && Math.abs(p.cy - cy) < p.rise + em / 2,
          )
        )
          continue;
        if (segments.some(([a, b]) => crosses(a, b, cx, cy, half))) continue;
        node.setAttribute("x", cx);
        node.setAttribute("y", cy);
        occupied.push({ cx, cy, half, rise: em / 2 });
        return true;
      }
    }
    if (!place(text)) {
      const item = key.ownerDocument.createElement("li");
      item.textContent = text;
      key.append(item);
      if (!place("[" + key.childElementCount + "]")) node.remove();
    }
  };
}

function drawAxes(group, visual, bounds, segments, label) {
  const { x, y, left, right, top, bottom } = bounds;
  const a = x(0);
  const b = y(0);
  let d = `M0 ${b}H${width}M${a} 0V${height}`;
  const tick = em / 4;
  for (const v of [left, right]) {
    if (!v) continue;
    d += `M${x(v)} ${b - tick}v${2 * tick}`;
    label(String(v), () => [
      [x(v), b + em],
      [x(v), b - em],
    ]);
  }
  for (const v of [bottom, top]) {
    if (!v) continue;
    d += `M${a - tick} ${y(v)}h${2 * tick}`;
    label(String(v), (half) => [
      [a - half - em / 2, y(v)],
      [a + half + em / 2, y(v)],
    ]);
  }
  element(group, "path", { class: "figure-axes", d });
  label(visual.xLabel || "x", (half) => [
    [width + half + em / 2, b],
    [width - half, height + 2 * em],
  ]);
  label(visual.yLabel || "y", (half) => [
    [a, -em],
    [half, -em],
  ]);
  segments.push([
    [0, b],
    [width, b],
  ]);
  segments.push([
    [a, 0],
    [a, height],
  ]);
}

function drawCaptions(captions, label) {
  for (const { path, caption, index } of captions) {
    const length = path.getTotalLength();
    const anchors = [length / 2, length / 4, (length * 3) / 4].map((t) => path.getPointAtLength(t));
    label(
      caption,
      (half) =>
        anchors.flatMap(({ x, y }) => {
          const dx = (x < width / 2 ? -1 : 1) * (half + em / 2);
          const dy = y <= height / 2 ? -em : em;
          return [
            [x, y + dy],
            [x + dx, y],
            [x, y - dy],
            [x - dx, y],
            [x + dx, y + dy],
            [x - dx, y + dy],
            [x + dx, y - dy],
            [x - dx, y - dy],
          ];
        }),
      index,
    );
  }
}

function addReplay(container, svg, steps) {
  svg.style.setProperty("--steps", steps);
  svg.classList.add("figure-video");
  const replay = container.ownerDocument.createElement("button");
  replay.type = "button";
  replay.className = "figure-replay";
  replay.textContent = "Replay";
  replay.addEventListener("click", () => {
    for (const animation of svg.getAnimations({ subtree: true })) {
      animation.currentTime = 0;
      animation.play();
    }
  });
  container.append(replay);
}

/** Draw validated coordinates only. All provider-supplied descriptions are plain text. */
export function showFigure(container, visual, animate) {
  container.replaceChildren();
  container.hidden = !visual;
  if (!visual) return;

  if (visual.type === "circuit") return drawCircuit(container, visual, animate);
  const doc = container.ownerDocument;
  const svg = element(container, "svg", {
    class: "course-figure",
    role: "img",
    "aria-label": visual.alt,
    viewBox: [-margin, -margin, width + 2 * margin, height + 2 * margin].join(" "),
  });
  const bounds = projection(visual);
  const { x, y } = bounds;
  const axes = element(svg, "g", {});

  const strokes = element(svg, "g", {});
  const segments = [];
  const captions = [];
  for (const [index, { points, label: caption }] of visual.paths.entries()) {
    const line = points.map(([u, v]) => [x(u), y(v)]);
    const path = element(strokes, "path", {
      d: "M" + line.join(" L"),
      pathLength: 1,
      class: "figure-line",
    });
    path.style.setProperty("--step", index);
    for (let i = 1; i < line.length; i++) segments.push([line[i - 1], line[i]]);
    if (caption) captions.push({ path, caption, index });
  }

  const key = doc.createElement("ol");
  key.className = "figure-key";
  const label = placeLabels(svg, segments, key);
  if (visual.type === "plot") drawAxes(axes, visual, bounds, segments, label);
  drawCaptions(captions, label);
  if (key.childElementCount) container.append(key);
  if (animate) addReplay(container, svg, visual.paths.length);
}

// Draw each two-terminal part along its own x-axis. The first pin is on
// the left before rotation. The minus sign must stay horizontal on screen.
function symbol(kind, vertical) {
  const ring = "M-14 0a14 14 0 1 0 28 0a14 14 0 1 0 -28 0";
  const contacts = "M-13 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M9 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0";
  switch (kind) {
    case "resistor":
      return [14, "M-14 -6h28v12h-28Z"];
    case "capacitor":
      return [3, "M-3 -12v24M3 -12v24"];
    case "inductor":
      return [16, "M-16 0" + "a4 6 0 0 1 8 0".repeat(4)];
    case "diode":
      return [8, "M-8 -10L8 0L-8 10ZM8 -10v20"];
    case "battery":
      return [9, "M-9 -13v26M-3 -7v14M3 -13v26M9 -7v14"];
    case "voltage":
      return [14, ring + "M-10 0h7M-6.5 -3.5v7" + (vertical ? "M6.5 -3.5v7" : "M3 0h7")];
    case "current":
      return [14, ring + "M-8 0h16M2 -5L8 0L2 5"];
    case "switch-open":
      return [13, contacts + "M-9 -1L8 -12"];
    case "switch-closed":
      return [13, contacts + "M-9 0H9"];
  }
}

// One grid interval is the existing 3em figure margin. Each amplifier and
// transistor uses a two-interval square. Inputs are left, output is right.
const grid = margin;

function drawPart(group, kind, pins) {
  const [[x, y], b, c] = pins;
  if (kind === "ground") {
    element(group, "path", {
      transform: `translate(${x} ${y})`,
      d: "M0 0V12M-12 12h24M-8 17h16M-4 22h8",
    });
  } else if (c) {
    // The pointing end of the emitter arrow distinguishes NPN from PNP.
    const amp = "M0 0H8V28H20M0 96H8V68H20M20 8V88L84 48ZM84 48H96" + "M26 28H36M26 68H36M31 63V73";
    const transistor =
      "M0 48H32M32 24V72M32 36L64 16V0H96M32 60L64 80V96H96" +
      (kind === "npn" ? "M46 63L56 75L41 72Z" : "M56 68L41 66L50 78Z");
    element(group, "path", {
      transform: `translate(${x} ${Math.min(y, b[1])})`,
      d: kind === "op-amp" ? amp : transistor,
    });
  } else if (kind === "wire") {
    element(group, "path", { d: `M${x} ${y}L${b[0]} ${b[1]}` });
  } else {
    const dx = b[0] - x;
    const dy = b[1] - y;
    const rotation = dx ? (dx < 0 ? 180 : 0) : Math.sign(dy) * 90;
    const [end, glyph] = symbol(kind, !dx);
    const reach = (Math.abs(dx) + Math.abs(dy)) / 2;
    element(group, "path", {
      transform: `translate(${x + dx / 2} ${y + dy / 2}) rotate(${rotation})`,
      d: `M${-reach} 0H${-end}M${reach} 0H${end}` + glyph,
    });
  }
}

// Empty rows and columns carry no distance information. Compact them so
// even extreme safe integer coordinates cannot produce an enormous canvas.
function circuitAxis(components, axis) {
  const values = new Set();
  for (const { pins } of components) {
    for (const point of pins) values.add(point[axis]);
    if (pins.length === 3 && axis === 0) values.add(pins[0][0] + 1);
  }
  return new Map([...values].sort((a, b) => a - b).map((n, i) => [n, i * grid]));
}

function drawJunctions(svg, nodes, wires) {
  for (const { x, y, steps } of nodes.values()) {
    // A pin meeting the middle of an intact wire adds two branches. A
    // crossing without a pin has no node at all.
    for (const {
      pins: [[a, b], [c, d]],
      step,
    } of wires) {
      if (
        (y === b && y === d && x > Math.min(a, c) && x < Math.max(a, c)) ||
        (x === a && x === c && y > Math.min(b, d) && y < Math.max(b, d))
      )
        steps.push(step, step);
    }
    if (steps.length < 3) continue;
    const dot = element(svg, "circle", {
      class: "figure-caption",
      cx: x,
      cy: y,
      r: em / 6,
      fill: "currentColor",
    });
    dot.style.setProperty("--step", steps.sort((a, b) => a - b)[2]);
  }
}

function drawCircuit(container, { alt, components }, animate) {
  const doc = container.ownerDocument;
  const pan = doc.createElement("div");
  pan.className = "circuit-pan";
  container.append(pan);
  const svg = element(pan, "svg", { class: "course-figure", role: "img", "aria-label": alt });
  const xs = circuitAxis(components, 0);
  const ys = circuitAxis(components, 1);
  const w = (xs.size - 1) * grid;
  const h = (ys.size - 1) * grid;
  const key = doc.createElement("ol");
  key.className = "figure-key";
  const occupied = [];
  const label = placeLabels(svg, [], key, { w, h, edge: 2 * margin, occupied });
  const nodes = new Map();
  const wires = [];
  const captions = [];
  for (const [step, part] of components.entries()) {
    const pins = part.pins.map(([x, y]) => [xs.get(x), ys.get(y)]);
    for (const [x, y] of pins) {
      const id = `${x},${y}`;
      if (!nodes.has(id)) nodes.set(id, { x, y, steps: [] });
      nodes.get(id).steps.push(step);
    }
    if (part.kind === "wire") wires.push({ pins, step });
    const group = element(svg, "g", { class: "figure-caption" });
    group.style.setProperty("--step", step);
    drawPart(group, part.kind, pins);
    const { x, y, width, height } = group.getBBox();
    const box = {
      cx: x + width / 2,
      cy: y + height / 2,
      half: width / 2 + em / 4,
      rise: height / 2 + em / 4,
    };
    occupied.push(box);
    if (part.label) {
      element(group, "title", {}).textContent = part.label;
      captions.push({ text: part.label, box, step });
    }
  }
  drawJunctions(svg, nodes, wires);
  for (const {
    text,
    box: { cx, cy, half, rise },
    step,
  } of captions) {
    label(
      text,
      (size) => {
        const dx = (cx < w / 2 ? -1 : 1) * (half + size + em / 4);
        const dy = (cy <= h / 2 ? -1 : 1) * (rise + em);
        const sides = [
          [cx + dx, cy],
          [cx - dx, cy],
        ];
        const ends = [
          [cx, cy + dy],
          [cx, cy - dy],
        ];
        return rise > half ? [...sides, ...ends] : [...ends, ...sides];
      },
      step,
    );
  }
  const { x, y, width, height } = svg.getBBox();
  svg.setAttribute("viewBox", [x - em / 2, y - em / 2, width + em, height + em].join(" "));
  svg.style.setProperty("--circuit-width", `${(width + em) / em}rem`);
  if (pan.scrollWidth > pan.clientWidth) pan.tabIndex = 0;
  if (key.childElementCount) container.append(key);
  if (animate) addReplay(container, svg, components.length);
}
