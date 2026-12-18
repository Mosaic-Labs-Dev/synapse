import { describe, expect, it, vi } from "vitest";
import {
  KeyStore,
  REASON_TEXT,
  isPlausibleKey,
  type SecretCipher,
  type SecretFile,
} from "../src/key-store.js";

const KEY = "sk-synthetic-0123456789abcdef";

/** Stands in for safeStorage: a reversible transform that never leaves the key readable. */
function fakeCipher(overrides: Partial<SecretCipher> = {}): SecretCipher {
  return {
    isEncryptionAvailable: () => true,
    getSelectedStorageBackend: () => "gnome_libsecret",
    encryptString: (text) => Buffer.from(Buffer.from(text, "utf8").map((byte) => byte ^ 0x5a)),
    decryptString: (data) => Buffer.from(data.map((byte) => byte ^ 0x5a)).toString("utf8"),
    ...overrides,
  };
}

function memoryFile(): SecretFile & { data: Buffer | null } {
  const file = {
    data: null as Buffer | null,
    read: async () => file.data,
    write: async (data: Buffer) => {
      file.data = Buffer.from(data);
    },
    remove: async () => {
      file.data = null;
    },
  };
  return file;
}

describe("KeyStore", () => {
  it.each(["darwin", "win32"] as const)("saves and reads back the key on %s", async (platform) => {
    const file = memoryFile();
    const store = new KeyStore(
      fakeCipher({ getSelectedStorageBackend: undefined }),
      file,
      platform,
    );
    expect(await store.save(KEY)).toEqual({ ok: true });
    expect(await store.read()).toBe(KEY);
    expect(await store.status()).toEqual({ saved: true, secureStorage: true });
  });

  it("writes only encrypted bytes, never the key", async () => {
    const file = memoryFile();
    await new KeyStore(fakeCipher(), file, "linux").save(KEY);
    expect(file.data).not.toBeNull();
    expect(file.data!.toString("utf8")).not.toContain(KEY);
    expect(file.data!.toString("latin1")).not.toContain(KEY);
  });

  it.each(["gnome_libsecret", "kwallet", "kwallet5", "kwallet6"])(
    "accepts the %s backend on Linux",
    async (backend) => {
      const store = new KeyStore(
        fakeCipher({ getSelectedStorageBackend: () => backend }),
        memoryFile(),
        "linux",
      );
      expect(await store.save(KEY)).toEqual({ ok: true });
    },
  );

  it.each(["basic_text", "unknown", ""])(
    "refuses the unverified %j backend on Linux and saves nothing",
    async (backend) => {
      const file = memoryFile();
      const store = new KeyStore(
        fakeCipher({ getSelectedStorageBackend: () => backend }),
        file,
        "linux",
      );
      expect(await store.save(KEY)).toEqual({ ok: false, reason: "unverified-credential-store" });
      expect(file.data).toBeNull();
      expect(await store.status()).toEqual({
        saved: false,
        secureStorage: false,
        reason: "unverified-credential-store",
      });
    },
  );

  it("refuses on Linux when the backend can't be asked", async () => {
    const throwing = fakeCipher({
      getSelectedStorageBackend: () => {
        throw new Error("not ready");
      },
    });
    const missing = fakeCipher({ getSelectedStorageBackend: undefined });
    for (const cipher of [throwing, missing]) {
      const file = memoryFile();
      expect(await new KeyStore(cipher, file, "linux").save(KEY)).toEqual({
        ok: false,
        reason: "unverified-credential-store",
      });
      expect(file.data).toBeNull();
    }
  });

  it("refuses when no credential store is available or the check throws", async () => {
    const off = fakeCipher({ isEncryptionAvailable: () => false });
    const throwing = fakeCipher({
      isEncryptionAvailable: () => {
        throw new Error("locked");
      },
    });
    for (const cipher of [off, throwing]) {
      const file = memoryFile();
      expect(await new KeyStore(cipher, file, "darwin").save(KEY)).toEqual({
        ok: false,
        reason: "no-credential-store",
      });
      expect(file.data).toBeNull();
    }
  });

  it("refuses a cipher that leaves the key readable", async () => {
    const file = memoryFile();
    const plain = fakeCipher({
      encryptString: (text) => Buffer.from(`v10${text}`),
      decryptString: (data) => data.toString().slice(3),
    });
    expect(await new KeyStore(plain, file, "darwin").save(KEY)).toEqual({
      ok: false,
      reason: "save-failed",
    });
    expect(file.data).toBeNull();
  });

  it("refuses when the encrypted key doesn't decrypt back", async () => {
    const file = memoryFile();
    const broken = fakeCipher({ decryptString: () => "something else" });
    expect(await new KeyStore(broken, file, "darwin").save(KEY)).toEqual({
      ok: false,
      reason: "save-failed",
    });
    expect(file.data).toBeNull();
  });

  it("reports a failed encryption or write without the key or the error", async () => {
    const encryptFails = fakeCipher({
      encryptString: (text) => {
        throw new Error(`denied for ${text}`);
      },
    });
    const writeFails = {
      ...memoryFile(),
      write: async () => Promise.reject(new Error(`disk full ${KEY}`)),
    };
    const results = [
      await new KeyStore(encryptFails, memoryFile(), "darwin").save(KEY),
      await new KeyStore(fakeCipher(), writeFails, "darwin").save(KEY),
    ];
    for (const result of results) {
      expect(result).toEqual({ ok: false, reason: "save-failed" });
      expect(JSON.stringify(result)).not.toContain(KEY);
    }
  });

  it.each([undefined, null, 42, "", " ", "sk with space", "sk-key\n", "sk\u0000x", { key: KEY }])(
    "rejects %j as a key",
    async (key) => {
      const file = memoryFile();
      expect(await new KeyStore(fakeCipher(), file, "darwin").save(key)).toEqual({
        ok: false,
        reason: "invalid-key",
      });
      expect(file.data).toBeNull();
    },
  );

  it("replaces a saved key, and removes it", async () => {
    const store = new KeyStore(fakeCipher(), memoryFile(), "darwin");
    await store.save(KEY);
    await store.save("sk-second");
    expect(await store.read()).toBe("sk-second");
    await store.remove();
    expect(await store.read()).toBeNull();
    expect(await store.status()).toEqual({ saved: false, secureStorage: true });
  });

  it("reads nothing once the credential store becomes unverified", async () => {
    let backend = "kwallet6";
    const store = new KeyStore(
      fakeCipher({ getSelectedStorageBackend: () => backend }),
      memoryFile(),
      "linux",
    );
    await store.save(KEY);
    backend = "basic_text";
    expect(await store.read()).toBeNull();
    expect(await store.status()).toEqual({
      saved: true,
      secureStorage: false,
      reason: "unverified-credential-store",
    });
  });

  it("reads nothing when the saved bytes don't decrypt or the file can't be read", async () => {
    const file = memoryFile();
    file.data = Buffer.from("garbage");
    const store = new KeyStore(
      fakeCipher({
        decryptString: () => {
          throw new Error("bad");
        },
      }),
      file,
      "darwin",
    );
    expect(await store.read()).toBeNull();

    const unreadable = { ...memoryFile(), read: async () => Promise.reject(new Error("EACCES")) };
    const other = new KeyStore(fakeCipher(), unreadable, "darwin");
    expect(await other.read()).toBeNull();
    expect((await other.status()).saved).toBe(false);
  });

  it("treats an empty file as no key", async () => {
    const file = memoryFile();
    file.data = Buffer.alloc(0);
    const decrypt = vi.fn(() => "");
    const store = new KeyStore(fakeCipher({ decryptString: decrypt }), file, "darwin");
    expect(await store.read()).toBeNull();
    expect(decrypt).not.toHaveBeenCalled();
  });
});

describe("reasons and key checks", () => {
  it("never mention a key", () => {
    for (const text of Object.values(REASON_TEXT)) expect(text).not.toMatch(/sk-/);
  });

  it("accepts typical provider keys", () => {
    expect(isPlausibleKey("sk-proj-abc_DEF-123")).toBe(true);
    expect(isPlausibleKey("sk-ant-api03-xyz")).toBe(true);
  });
});
