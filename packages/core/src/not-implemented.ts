/** Thrown by stubs for parts of the design that aren't built yet. */
export class NotImplementedError extends Error {
  constructor(what: string, issue: number) {
    super(
      `${what} is not implemented yet: see https://github.com/Mosaic-Labs-Dev/vanilla/issues/${issue}`,
    );
    this.name = "NotImplementedError";
  }
}
