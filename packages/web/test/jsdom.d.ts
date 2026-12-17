// The small part of jsdom the accessibility tests use. @types/jsdom pulls in
// DOM library types that clash with Node's fetch types in packages/web.
declare module "jsdom" {
  export class JSDOM {
    constructor(html: string, options?: { runScripts?: "outside-only" });
    readonly window: { eval(code: string): unknown; document: unknown; close(): void };
  }
}
