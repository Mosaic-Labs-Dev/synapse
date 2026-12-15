// Loading tunables and resolving them for one student (ADR-0047, ADR-0048).

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import type { TunableOverride } from "../learner/types.js";
import { checkValue, TunablesFile, type TunableSpec, type TunableValue } from "./spec.js";

/** The global defaults file that ships with core. */
export const DEFAULT_TUNABLES_PATH = fileURLToPath(new URL("../../tunables.yaml", import.meta.url));

/** Thrown when code reads a tunable whose value is still TBD in the register. */
export class TunableNotSetError extends Error {
  constructor(readonly id: string) {
    super(
      `Tunable ${id} has no value yet (TBD in docs/parameters.md). ` +
        `Pick one in a PR that updates the register and packages/core/tunables.yaml.`,
    );
    this.name = "TunableNotSetError";
  }
}

export class InvalidTunablesError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidTunablesError";
  }
}

/** Parses and validates tunables from YAML text. */
export function parseTunables(yamlText: string): TunablesFile {
  const parsed = TunablesFile.safeParse(parseYaml(yamlText) ?? {});
  if (!parsed.success) {
    throw new InvalidTunablesError(`Tunables file is malformed: ${parsed.error.message}`);
  }
  // Each default must itself respect the spec's type and range.
  for (const [id, spec] of Object.entries(parsed.data)) {
    if (spec.value === null) continue;
    const problems = checkValue(spec, spec.value);
    if (problems.length > 0) {
      throw new InvalidTunablesError(`Tunable ${id}: default ${problems.join("; ")}`);
    }
  }
  return parsed.data;
}

/** Reads and validates a tunables file. Defaults to the one that ships with core. */
export async function loadTunables(path: string = DEFAULT_TUNABLES_PATH): Promise<Tunables> {
  return new Tunables(parseTunables(await readFile(path, "utf8")));
}

/**
 * The global defaults, plus optional per-student overrides.
 *
 * Read values with `get(id)`. For a student, use `forStudent(overrides)`:
 * their manual value wins, then their learned value, then the default.
 */
export class Tunables {
  constructor(
    private readonly specs: TunablesFile,
    private readonly overrides: Record<string, TunableOverride> = {},
  ) {}

  /** All tunable IDs, in file order. */
  ids(): string[] {
    return Object.keys(this.specs);
  }

  spec(id: string): TunableSpec {
    const spec = this.specs[id];
    if (!spec) throw new Error(`Unknown tunable ${id}; is it in packages/core/tunables.yaml?`);
    return spec;
  }

  /** Where this student's value comes from, for logging and display. */
  sourceOf(id: string): "manual" | "learned" | "default" | "unset" {
    const override = this.overrides[id];
    if (override?.manual) return "manual";
    if (override?.learned) return "learned";
    return this.spec(id).value === null ? "unset" : "default";
  }

  /** The value in use. Throws TunableNotSetError if it is still TBD. */
  get<T extends TunableValue = TunableValue>(id: string): T {
    const override = this.overrides[id];
    const chosen = override?.manual ?? override?.learned;
    if (chosen) return chosen.value as T;
    const value = this.spec(id).value;
    if (value === null) throw new TunableNotSetError(id);
    return value as T;
  }

  /** Shorthand for number tunables. */
  number(id: string): number {
    const value = this.get(id);
    if (typeof value !== "number") throw new Error(`Tunable ${id} is not a number`);
    return value;
  }

  /** A view of these tunables with one student's overrides applied. Validates them. */
  forStudent(overrides: Record<string, TunableOverride>): Tunables {
    for (const [id, override] of Object.entries(overrides)) {
      for (const entry of [override.manual, override.learned]) {
        if (entry) this.check(id, entry.value);
      }
    }
    return new Tunables(this.specs, overrides);
  }

  /**
   * Returns the student's overrides with one value set, validated against the
   * spec. Setting `manual` leaves any `learned` value in place (ADR-0048).
   */
  withOverride(
    current: Record<string, TunableOverride>,
    id: string,
    kind: "manual" | "learned",
    value: unknown,
    note?: string,
  ): Record<string, TunableOverride> {
    this.check(id, value);
    const entry = { value, setAt: new Date().toISOString(), ...(note ? { note } : {}) };
    return { ...current, [id]: { ...current[id], [kind]: entry } };
  }

  /** Returns the student's overrides with the manual value for `id` removed. */
  withoutManual(
    current: Record<string, TunableOverride>,
    id: string,
  ): Record<string, TunableOverride> {
    const { manual: _removed, ...rest } = current[id] ?? {};
    const next = { ...current, [id]: rest };
    if (!rest.learned) delete next[id];
    return next;
  }

  private check(id: string, value: unknown): void {
    const problems = checkValue(this.spec(id), value);
    if (problems.length > 0) {
      throw new InvalidTunablesError(`Value for ${id}: ${problems.join("; ")}`);
    }
  }
}
