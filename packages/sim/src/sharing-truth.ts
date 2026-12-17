// Simulator only. See docs/research/350-ability-correlation.md, sensitivity analysis.
// Each row maps independent standard normal item draws to one unit-variance
// residual. Its dot product with another row gives their residual correlation.
export function sharingBasis(parents: readonly (readonly number[])[], rho: number): number[][] {
  if (!(rho >= 0 && rho <= 1)) throw new RangeError("Expected rho in [0, 1]");
  const children = parents.map((): number[] => []);
  const remaining = parents.map((list, i) => {
    const distinct = new Set(list);
    for (const p of distinct) {
      if (!Number.isInteger(p) || !children[p]) throw new RangeError("Invalid parent index");
      children[p].push(i);
    }
    return distinct.size;
  });

  // Process roots first. Each child accumulates its parents' rows until
  // all of them are ready, regardless of the input order.
  const ready = remaining.flatMap((n, i) => (n === 0 ? [i] : []));
  const rows = parents.map(() => Array<number>(parents.length).fill(0));
  for (const i of ready) {
    const row = rows[i]!;
    if (parents[i]!.length === 0) {
      row[i] = 1;
    } else {
      // Parents can share ancestors. Normalise the sum by its actual norm.
      // No parent depends on i's own draw in an acyclic graph.
      const norm = Math.sqrt(row.reduce((sum, x) => sum + x * x, 0));
      for (let j = 0; j < row.length; j++) row[j] = (rho * row[j]!) / norm;
      row[i] = Math.sqrt(1 - rho * rho);
    }
    for (const child of children[i]!) {
      const target = rows[child]!;
      for (let j = 0; j < row.length; j++) target[j] = target[j]! + row[j]!;
      remaining[child] = remaining[child]! - 1;
      if (remaining[child] === 0) ready.push(child);
    }
  }
  if (ready.length !== parents.length) throw new RangeError("Cycle in truth graph");
  return rows;
}

/** Deviations from the chosen mean. Reuse the same draws across tutor arms. */
export function sharingAbilities(
  basis: readonly (readonly number[])[],
  topics: readonly number[],
  sd: { student: number; topic: number; item: number },
  draws: { student: number; topic: readonly number[]; item: readonly number[] },
): number[] {
  if (![sd.student, sd.topic, sd.item].every((s) => Number.isFinite(s) && s >= 0)) {
    throw new RangeError("Expected finite nonnegative spreads");
  }
  if (topics.length !== basis.length || draws.item.length !== basis.length) {
    throw new RangeError("Expected a topic and an innovation per item");
  }
  return basis.map((row, i) => {
    const topic = topics[i]!;
    if (
      row.length !== basis.length ||
      !Number.isInteger(topic) ||
      !Number.isFinite(draws.topic[topic])
    ) {
      throw new RangeError("Invalid basis row or topic index");
    }
    const residual = row.reduce((sum, weight, j) => sum + weight * draws.item[j]!, 0);
    const value = sd.student * draws.student + sd.topic * draws.topic[topic]! + sd.item * residual;
    if (!Number.isFinite(value)) throw new RangeError("Nonfinite ability deviation");
    return value;
  });
}
