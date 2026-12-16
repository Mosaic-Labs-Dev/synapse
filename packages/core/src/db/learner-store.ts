// The model is updated a row at a time. Never replace a learner's whole
// record to change one item or apply a manual override (ADR-0082).
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import {
  Ability,
  FsrsState,
  LearnerRecord,
  OverrideValue,
  type TunableOverride,
} from "../learner/types.js";
import { ItemId } from "../map/types.js";
import { utcNow, uuidv7 } from "./ids.js";

type OverrideRow = {
  tunableId: string;
  source: keyof TunableOverride;
  valueJson: string;
  setAt: string;
  note: string | null;
};

export class LearnerStore {
  constructor(private readonly db: DatabaseSync) {}

  /** One snapshot, even when another connection is updating the model. */
  read(learnerId: string): LearnerRecord | null {
    this.db.exec("SAVEPOINT read_learner");
    try {
      const row = this.db
        .prepare("SELECT exam_date AS examDate FROM learners WHERE id = ?")
        .get(learnerId);
      if (!row) return null;
      const abilities = this.db
        .prepare(
          "SELECT item_id AS itemId, mean, uncertainty FROM item_abilities WHERE learner_id = ?",
        )
        .all(learnerId) as (Ability & { itemId: string })[];
      const states = this.db
        .prepare(
          `SELECT item_id AS itemId, stability, difficulty, last_review AS lastReview, due
          FROM fsrs_states WHERE learner_id = ?`,
        )
        .all(learnerId) as (FsrsState & { itemId: string })[];
      const overrides = this.db
        .prepare(
          `SELECT tunable_id AS tunableId, source, value_json AS valueJson, set_at AS setAt, note
          FROM tunable_overrides WHERE learner_id = ?`,
        )
        .all(learnerId) as OverrideRow[];
      const tunableOverrides: LearnerRecord["tunableOverrides"] = Object.create(null);
      for (const { tunableId, source, valueJson, setAt, note } of overrides) {
        const entry = (tunableOverrides[tunableId] ??= {});
        entry[source] = OverrideValue.parse({
          value: JSON.parse(valueJson),
          setAt,
          ...(note === null ? {} : { note }),
        });
      }
      // Validate each row before indexing it. Parsing the assembled dictionaries
      // as Zod records would omit a valid ItemId named "__proto__".
      return {
        studentId: LearnerRecord.shape.studentId.parse(learnerId),
        ...(row.examDate === null
          ? {}
          : { examDate: LearnerRecord.shape.examDate.parse(row.examDate) }),
        abilities: Object.fromEntries(
          abilities.map(({ itemId, ...ability }) => [ItemId.parse(itemId), Ability.parse(ability)]),
        ),
        fsrs: Object.fromEntries(
          states.map(({ itemId, ...state }) => [ItemId.parse(itemId), FsrsState.parse(state)]),
        ),
        tunableOverrides,
      };
    } finally {
      this.db.exec("RELEASE read_learner");
    }
  }

  setExamDate(learnerId: string, date: string): void {
    const { changes } = this.db
      .prepare("UPDATE learners SET exam_date = ?, updated_at = ? WHERE id = ?")
      .run(LearnerRecord.shape.examDate.unwrap().parse(date), utcNow(), learnerId);
    if (!changes) throw new Error("Unknown learner");
  }

  setAbility(learnerId: string, itemId: string, ability: Ability): void {
    const { mean, uncertainty } = Ability.parse(ability);
    const now = utcNow();
    this.db
      .prepare(
        `INSERT INTO item_abilities
        (id, learner_id, item_id, mean, uncertainty, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (learner_id, item_id) DO UPDATE SET
          mean = excluded.mean, uncertainty = excluded.uncertainty, updated_at = excluded.updated_at`,
      )
      .run(uuidv7(), learnerId, ItemId.parse(itemId), mean, uncertainty, now, now);
  }

  setFsrs(learnerId: string, itemId: string, state: FsrsState): void {
    const { stability, difficulty, lastReview, due } = FsrsState.parse(state);
    const now = utcNow();
    this.db
      .prepare(
        `INSERT INTO fsrs_states
        (id, learner_id, item_id, stability, difficulty, last_review, due, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (learner_id, item_id) DO UPDATE SET
          stability = excluded.stability, difficulty = excluded.difficulty,
          last_review = excluded.last_review, due = excluded.due, updated_at = excluded.updated_at`,
      )
      .run(
        uuidv7(),
        learnerId,
        ItemId.parse(itemId),
        stability,
        difficulty,
        lastReview,
        due,
        now,
        now,
      );
  }

  /** Store one source independently. Tunables.forStudent checks the active spec. */
  setOverride(
    learnerId: string,
    tunableId: string,
    source: keyof TunableOverride,
    entry: OverrideValue,
  ): void {
    const { value, setAt, note } = OverrideValue.parse(entry);
    z.json().parse(value);
    const valueJson = JSON.stringify(value);
    const now = utcNow();
    this.db
      .prepare(
        `INSERT INTO tunable_overrides
        (id, learner_id, tunable_id, source, value_json, set_at, note, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (learner_id, tunable_id, source) DO UPDATE SET
          value_json = excluded.value_json, set_at = excluded.set_at,
          note = excluded.note, updated_at = excluded.updated_at`,
      )
      .run(uuidv7(), learnerId, tunableId, source, valueJson, setAt, note ?? null, now, now);
  }
}
