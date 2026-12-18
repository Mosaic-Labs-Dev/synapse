// Keeps the student's API key (#186, ADR-0075).
//
// The key is saved only when an OS credential store protects it: Electron's
// safeStorage encrypts it with a key held by macOS Keychain, Windows DPAPI or,
// on Linux, GNOME libsecret or KWallet. On Linux, safeStorage falls back to a
// hardcoded password ("basic_text") when no secret service is running; that
// is not protection, so the key is refused and not saved. Only the encrypted
// bytes are written to disk, never the key itself.
//
// The key is never logged, never put in an error message and never sent back
// to the renderer. `read()` is for the main process's own model calls.

/** The parts of Electron's safeStorage (synchronous API) this store uses. */
export interface SecretCipher {
  isEncryptionAvailable(): boolean;
  /** Linux only: which backend protects the encryption key. */
  getSelectedStorageBackend?(): string;
  encryptString(plainText: string): Buffer;
  decryptString(encrypted: Buffer): string;
}

/** Where the encrypted key is kept. */
export interface SecretFile {
  read(): Promise<Buffer | null>;
  /** Replaces the file in one step, readable only by the user. */
  write(data: Buffer): Promise<void>;
  remove(): Promise<void>;
}

/**
 * Linux backends that keep the encryption key in an OS credential store.
 * Named in Electron 45.7.0's safeStorage.getSelectedStorageBackend() docs
 * (https://github.com/electron/electron/blob/v45.7.0/docs/api/safe-storage.md).
 * "basic_text" and "unknown" are refused.
 */
export const VERIFIED_LINUX_BACKENDS: readonly string[] = [
  "gnome_libsecret",
  "kwallet",
  "kwallet5",
  "kwallet6",
];

export type Unavailable = "no-credential-store" | "unverified-credential-store";

export type KeyStatus =
  | { saved: boolean; secureStorage: true }
  | { saved: boolean; secureStorage: false; reason: Unavailable };

export type SaveResult =
  { ok: true } | { ok: false; reason: Unavailable | "invalid-key" | "save-failed" };

/** Human-readable reasons, safe to log or show: none contains the key. */
export const REASON_TEXT: Record<Unavailable | "invalid-key" | "save-failed", string> = {
  "no-credential-store": "No OS credential store is available, so the key was not saved.",
  "unverified-credential-store":
    "The OS credential store could not be verified (for example, no secret service is running), so the key was not saved.",
  "invalid-key": "That doesn't look like an API key.",
  "save-failed": "The key could not be saved.",
};

export class KeyStore {
  constructor(
    private readonly cipher: SecretCipher,
    private readonly file: SecretFile,
    private readonly platform: NodeJS.Platform,
  ) {}

  /** Whether secure storage can be used here, and if not, why. */
  availability(): { ok: true } | { ok: false; reason: Unavailable } {
    let available: boolean;
    try {
      available = this.cipher.isEncryptionAvailable();
    } catch {
      available = false;
    }
    if (!available) return { ok: false, reason: "no-credential-store" };
    if (this.platform === "linux") {
      let backend: string;
      try {
        backend = this.cipher.getSelectedStorageBackend?.() ?? "unknown";
      } catch {
        backend = "unknown";
      }
      if (!VERIFIED_LINUX_BACKENDS.includes(backend)) {
        return { ok: false, reason: "unverified-credential-store" };
      }
    }
    return { ok: true };
  }

  async status(): Promise<KeyStatus> {
    const saved = (await this.readFile()) !== null;
    const available = this.availability();
    return available.ok
      ? { saved, secureStorage: true }
      : { saved, secureStorage: false, reason: available.reason };
  }

  async save(key: unknown): Promise<SaveResult> {
    if (!isPlausibleKey(key)) return { ok: false, reason: "invalid-key" };
    const available = this.availability();
    if (!available.ok) return { ok: false, reason: available.reason };
    try {
      const encrypted = this.cipher.encryptString(key);
      // Refuse output that still carries the key in the clear, and check the
      // round trip before anything reaches the disk.
      if (encrypted.includes(Buffer.from(key, "utf8"))) return { ok: false, reason: "save-failed" };
      if (this.cipher.decryptString(encrypted) !== key) return { ok: false, reason: "save-failed" };
      await this.file.write(encrypted);
      return { ok: true };
    } catch {
      return { ok: false, reason: "save-failed" };
    }
  }

  /** The saved key, or null if none is saved or it can't be decrypted here. Main process only. */
  async read(): Promise<string | null> {
    if (!this.availability().ok) return null;
    const encrypted = await this.readFile();
    if (!encrypted) return null;
    try {
      return this.cipher.decryptString(encrypted);
    } catch {
      return null;
    }
  }

  async remove(): Promise<void> {
    await this.file.remove();
  }

  private async readFile(): Promise<Buffer | null> {
    try {
      const data = await this.file.read();
      return data && data.length > 0 ? data : null;
    } catch {
      return null;
    }
  }
}

/** A non-empty string with no whitespace or control characters, as provider keys are. */
export function isPlausibleKey(key: unknown): key is string {
  return typeof key === "string" && key.length > 0 && !/[\s\p{Cc}]/u.test(key);
}
