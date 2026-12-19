// Starts the core process and keeps it in step with the key. The core process
// is started with the study screens on when a key is saved and off when none
// is, so it is restarted when a key is saved or removed. Model calls it makes
// are answered here, in the main process, by the client in model-loop.ts.

import type { LlmClient } from "@vanilla/core";
import { CoreBridge, type RequestMessage } from "./bridge.js";
import { serveLlmMessage, type LlmReplyMessage } from "./llm-bridge.js";

/** The parts of Electron's UtilityProcess used here. */
export interface CoreChild {
  postMessage(message: RequestMessage | LlmReplyMessage): void;
  on(event: "message", listener: (data: unknown) => void): unknown;
  on(event: "exit", listener: (code: number) => void): unknown;
  kill(): unknown;
}

export class CoreSupervisor {
  private child!: CoreChild;
  private bridge!: CoreBridge;
  private withModel: boolean;

  constructor(
    private readonly fork: (withModel: boolean) => CoreChild,
    private readonly llm: LlmClient,
    withModel: boolean,
  ) {
    this.withModel = withModel;
    this.start();
  }

  /** Answers one vanilla://app/ request through the current core process. */
  fetch(request: Request): Promise<Response> {
    return this.bridge.fetch(request);
  }

  /** Restarts the core process if whether a key is saved has changed. */
  setWithModel(withModel: boolean): void {
    if (withModel === this.withModel) return;
    this.withModel = withModel;
    this.child.kill();
    this.start();
  }

  stop(): void {
    this.child.kill();
  }

  private start(): void {
    const child = this.fork(this.withModel);
    const bridge = new CoreBridge({ postMessage: (message) => child.postMessage(message) });
    child.on("message", (data) => {
      bridge.handleMessage(data);
      void serveLlmMessage(this.llm, data).then((reply) => {
        if (reply) child.postMessage(reply);
      });
    });
    child.on("exit", (code) => bridge.stop(`exit code ${code}`));
    this.child = child;
    this.bridge = bridge;
  }
}
