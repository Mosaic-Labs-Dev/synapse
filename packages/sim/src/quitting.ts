// Students ending a session early (#572, C89).
//
// After each answer the student may end the session. The chance has a base
// per answer and optional terms for a wrong mark on that answer and for the
// item's true difficulty, added on the log-odds scale. No value is built in:
// C89 is TBD, so runs sweep the base from 0 upward over the range in the
// research note (docs/research/376-session-quitting.md), and the two terms
// from no effect upward.

export interface QuitModel {
  /** Chance of ending the session after an answer, before the terms below. */
  perAnswer: number;
  /** Added to the log-odds when the answer was marked wrong. */
  afterWrong: number;
  /** Added to the log-odds per logit of the item's true difficulty. */
  difficulty: number;
}

/** The chance of ending the session after this answer. */
export function quitChance(model: QuitModel, markedWrong: boolean, difficulty: number): number {
  if (model.perAnswer === 0) return 0;
  const logOdds =
    Math.log(model.perAnswer / (1 - model.perAnswer)) +
    (markedWrong ? model.afterWrong : 0) +
    model.difficulty * difficulty;
  return 1 / (1 + Math.exp(-logOdds));
}

export function validateQuitModel(model: QuitModel): void {
  if (!(model.perAnswer >= 0 && model.perAnswer < 1)) {
    throw new RangeError("quit chance per answer must be from 0 up to, not including, 1");
  }
  if (!Number.isFinite(model.afterWrong) || !Number.isFinite(model.difficulty)) {
    throw new RangeError("quit terms must be finite numbers");
  }
}

/** Every combination of the swept values. */
export function quitGrid(
  perAnswer: readonly number[],
  afterWrong: readonly number[],
  difficulty: readonly number[],
): QuitModel[] {
  const grid: QuitModel[] = [];
  for (const p of perAnswer) {
    for (const w of afterWrong) {
      for (const d of difficulty) {
        const model = { perAnswer: p, afterWrong: w, difficulty: d };
        validateQuitModel(model);
        grid.push(model);
      }
    }
  }
  return grid;
}

/** How a quit model reads in the report. */
export function quitLabel(model: QuitModel): string {
  return `quit ${model.perAnswer} per answer, +${model.afterWrong} after wrong, +${model.difficulty} per difficulty`;
}
