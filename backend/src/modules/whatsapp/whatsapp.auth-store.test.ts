import {
  WhatsAppAuthStore,
  type AuthStatePersistence,
  type BaileysJsonCodec,
} from "./whatsapp.auth-store";

class FakeStorage implements AuthStatePersistence {
  saved: { encrypted: string; version: number } | null = null;
  saves = 0;

  async load() {
    return this.saved;
  }

  async save(encrypted: string, version: number) {
    this.saves += 1;
    this.saved = { encrypted, version };
  }

  async remove() {
    this.saved = null;
  }
}

// Minimal stand-in for Baileys' BufferJSON: proves Buffers survive the
// JSON.stringify/parse round-trip that the real codec provides.
const codec: BaileysJsonCodec = {
  replacer: (_key, value) =>
    Buffer.isBuffer(value)
      ? { __buffer: value.toString("hex") }
      : value,
  reviver: (_key, value: unknown) => {
    const v = value as { __buffer?: unknown; type?: unknown; data?: unknown } | null;
    if (v && typeof v === "object" && typeof v.__buffer === "string") {
      return Buffer.from(v.__buffer, "hex");
    }
    if (v && typeof v === "object" && v.type === "Buffer" && Array.isArray(v.data)) {
      return Buffer.from(v.data as number[]);
    }
    return value;
  },
};

const initCreds = () => ({ me: null, noiseKey: Buffer.from("key") });

describe("WhatsAppAuthStore", () => {
  it("persists creds and keys encrypted, then reloads them", async () => {
    const storage = new FakeStorage();
    const store = await WhatsAppAuthStore.open(storage, codec, initCreds);

    await store.setKeys({ "pre-key": { "1": { id: 1 } } });
    await store.flush();

    expect(storage.saved).not.toBeNull();
    expect(storage.saved!.encrypted.startsWith("v1:")).toBe(true);
    expect(storage.saved!.version).toBe(1);

    const reopened = await WhatsAppAuthStore.open(storage, codec, initCreds);
    expect(await reopened.getKeys("pre-key", ["1"])).toEqual({
      "1": { id: 1 },
    });
    expect(Buffer.isBuffer(reopened.creds.noiseKey)).toBe(true);
  });

  it("deletes keys set to null", async () => {
    const storage = new FakeStorage();
    const store = await WhatsAppAuthStore.open(storage, codec, initCreds);

    await store.setKeys({ session: { a: { x: 1 } } });
    await store.setKeys({ session: { a: null } });

    expect(await store.getKeys("session", ["a"])).toEqual({});
  });

  it("clear() removes the stored session", async () => {
    const storage = new FakeStorage();
    const store = await WhatsAppAuthStore.open(storage, codec, initCreds);
    await store.setKeys({ session: { a: { x: 1 } } });
    await store.flush();

    await store.clear();

    expect(storage.saved).toBeNull();
  });

  it("close() flushes without deleting the session", async () => {
    const storage = new FakeStorage();
    const store = await WhatsAppAuthStore.open(storage, codec, initCreds);
    await store.setKeys({ session: { b: { y: 2 } } });

    await store.close();

    expect(storage.saved).not.toBeNull();
  });

  it("ignores a corrupt stored payload instead of overwriting silently", async () => {
    const storage = new FakeStorage();
    storage.saved = { encrypted: "garbage", version: 1 };

    await expect(
      WhatsAppAuthStore.open(storage, codec, initCreds),
    ).rejects.toThrow();
  });
});
