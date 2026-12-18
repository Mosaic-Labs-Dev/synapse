// The renderer's only way to reach the host: three key operations, each
// checked for who is asking and what was sent. The preload script
// (preload.cts) exposes exactly these channels; a test keeps the two in step.

import { isAppUrl } from "./navigation.js";
import { REASON_TEXT, type KeyStatus, type KeyStore } from "./key-store.js";

export const CHANNELS = {
  keyStatus: "vanilla:key-status",
  keySave: "vanilla:key-save",
  keyRemove: "vanilla:key-remove",
} as const;
export type Channel = (typeof CHANNELS)[keyof typeof CHANNELS];

export type SaveReply = { ok: true } | { ok: false; message: string };

interface Handler {
  /** Exact number of arguments the channel takes. */
  arity: number;
  run(args: unknown[]): Promise<unknown>;
}

export function keyHandlers(
  keys: Pick<KeyStore, "status" | "save" | "remove">,
  log: (message: string) => void,
): Record<Channel, Handler> {
  return {
    [CHANNELS.keyStatus]: {
      arity: 0,
      run: (): Promise<KeyStatus> => keys.status(),
    },
    [CHANNELS.keySave]: {
      arity: 1,
      async run([key]): Promise<SaveReply> {
        const result = await keys.save(key);
        if (result.ok) return { ok: true };
        // The reason never contains the key.
        log(`API key not saved: ${result.reason}.`);
        return { ok: false, message: REASON_TEXT[result.reason] };
      },
    },
    [CHANNELS.keyRemove]: {
      arity: 0,
      async run(): Promise<{ ok: true }> {
        await keys.remove();
        return { ok: true };
      },
    },
  };
}

export class IpcRefused extends Error {
  constructor(reason: string) {
    super(`Request refused: ${reason}`);
    this.name = "IpcRefused";
  }
}

/** Checks one request and runs it. Throws IpcRefused, without echoing arguments, if it is not allowed. */
export async function handleRequest(
  handlers: Record<Channel, Handler>,
  channel: string,
  senderUrl: string | undefined,
  args: unknown[],
): Promise<unknown> {
  if (!Object.hasOwn(handlers, channel)) throw new IpcRefused("unknown channel");
  if (!senderUrl || !isAppUrl(senderUrl)) throw new IpcRefused("not from an app page");
  const handler = handlers[channel as Channel];
  if (args.length !== handler.arity) throw new IpcRefused("wrong number of arguments");
  return handler.run(args);
}

/** The parts of Electron's ipcMain used here. */
export interface IpcMainLike {
  handle(
    channel: string,
    listener: (event: { senderFrame: { url: string } | null }, ...args: unknown[]) => unknown,
  ): void;
}

export function registerIpc(ipcMain: IpcMainLike, handlers: Record<Channel, Handler>): void {
  for (const channel of Object.keys(handlers)) {
    ipcMain.handle(channel, (event, ...args) =>
      handleRequest(handlers, channel, event.senderFrame?.url, args),
    );
  }
}
