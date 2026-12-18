/**
 * Answer time is the raw span from a question first shown to the learner to
 * the answer sent, read from a client's monotonic clock (ADR-0058 B10,
 * ADR-0014 B4). No cut-offs or filtering here: those belong to the consumers.
 */
export function answerTimeOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

/** A timer for a client. Start it when the question first renders; read it on send. */
export class AnswerTimer {
  private startedAt: number | undefined;

  constructor(private readonly clock: () => number = () => performance.now()) {}

  /** Starts on the first call only, so a re-render doesn't restart it. */
  start(): void {
    this.startedAt ??= this.clock();
  }

  /** Milliseconds since the first start, or null when it never started. */
  elapsedMs(): number | null {
    return this.startedAt === undefined ? null : Math.max(0, this.clock() - this.startedAt);
  }
}
