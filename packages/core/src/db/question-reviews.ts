import type { DatabaseSync } from "node:sqlite";
import { ItemId } from "../map/types.js";
import { QuestionDropReason } from "../questions/question-review.js";
import { QuestionFormat } from "../queue/types.js";
import { utcNow, uuidv7 } from "./ids.js";

const selection = ItemId.regex(/\S/).array().nonempty();

/** A private record for one learner. No prompts, keys, model replies or provider errors. */
export class QuestionReviews {
  constructor(
    private readonly db: DatabaseSync,
    private readonly learnerId: string,
  ) {}

  record(format: QuestionFormat, itemIds: string[], reasons: QuestionDropReason[]): string {
    // A caller's later rollback must never undo an approval we have already returned.
    if (this.db.isTransaction) throw new Error("Cannot record a review inside a transaction");
    const id = uuidv7();
    const now = utcNow();
    const { changes } = this.db
      .prepare(
        `INSERT INTO question_reviews
           (id, learner_id, format, item_ids, reasons, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        this.learnerId,
        QuestionFormat.parse(format),
        JSON.stringify(selection.parse(itemIds)),
        JSON.stringify(QuestionDropReason.array().parse(reasons)),
        now,
        now,
      );
    if (changes !== 1) throw new Error("Question review was not saved");
    return id;
  }

  list() {
    const rows = this.db
      .prepare(
        `SELECT id, format, item_ids, reasons, created_at FROM question_reviews
         WHERE learner_id = ? ORDER BY created_at, id`,
      )
      .all(this.learnerId) as {
      id: string;
      format: string;
      item_ids: string;
      reasons: string;
      created_at: string;
    }[];
    return rows.map((row) => ({
      id: row.id,
      format: QuestionFormat.parse(row.format),
      itemIds: selection.parse(JSON.parse(row.item_ids)),
      reasons: QuestionDropReason.array().parse(JSON.parse(row.reasons)),
      createdAt: row.created_at,
    }));
  }
}
