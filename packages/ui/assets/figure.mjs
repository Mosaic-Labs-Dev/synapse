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

function placeLabels(svg, segments, key) {
  const occupied = [];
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
        if (cx - half < -margin || cx + half > width + margin) continue;
        if (cy - em / 2 < -margin || cy + em / 2 > height + margin) continue;
        if (occupied.some((p) => Math.abs(p.cx - cx) < p.half + half && Math.abs(p.cy - cy) < em))
          continue;
        if (segments.some(([a, b]) => crosses(a, b, cx, cy, half))) continue;
        node.setAttribute("x", cx);
        node.setAttribute("y", cy);
        occupied.push({ cx, cy, half });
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
