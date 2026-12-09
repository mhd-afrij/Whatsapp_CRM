import {
  WHATSAPP_ENCRYPTION_VERSION,
  decryptSessionData,
  encryptSessionData,
} from "./whatsapp-crypto";
import type { WhatsAppSessionRow } from "./whatsapp.repository";

/** Baileys' BufferJSON replacer/reviver keeps Buffers intact across JSON. */
export interface BaileysJsonCodec {
  replacer: (key: string, value: unknown) => unknown;
  reviver: (key: string, value: unknown) => unknown;
}

export interface AuthStatePersistence {
  load(): Promise<WhatsAppSessionRow | null>;
  save(encrypted: string, version: number): Promise<void>;
  remove(): Promise<void>;
}

interface SerializedAuthState {
  creds: Record<string, unknown>;
  keys: Record<string, Record<string, unknown>>;
}

const FLUSH_DELAY_MS = 1500;

function emptyState(creds: Record<string, unknown>): SerializedAuthState {
  return { creds, keys: {} };
}

/**
 * Persists the complete Baileys auth state (creds + Signal keys), encrypted
 * with AES-256-GCM. Writes are debounced and serialized so frequent key
 * updates cannot interleave or drop the latest value.
 */
export class WhatsAppAuthStore {
  private state: SerializedAuthState;
  private dirty = false;
  private closed = false;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private writing: Promise<void> = Promise.resolve();

  private constructor(
    private readonly storage: AuthStatePersistence,
    private readonly codec: BaileysJsonCodec,
    state: SerializedAuthState,
  ) {
    this.state = state;
  }

  static async open(
    storage: AuthStatePersistence,
    codec: BaileysJsonCodec,
    initCreds: () => Record<string, unknown>,
  ): Promise<WhatsAppAuthStore> {
    const row = await storage.load();
    if (!row) {
      return new WhatsAppAuthStore(storage, codec, emptyState(initCreds()));
    }

    const parsed = JSON.parse(
      decryptSessionData(row.encrypted),
      codec.reviver,
    ) as Partial<SerializedAuthState>;

    if (!parsed || typeof parsed !== "object" || !parsed.creds) {
      throw new Error("Stored WhatsApp auth state is incomplete");
    }

    return new WhatsAppAuthStore(storage, codec, {
      creds: parsed.creds,
      keys:
        parsed.keys && typeof parsed.keys === "object" ? parsed.keys : {},
    });
  }

  get creds(): Record<string, unknown> {
    return this.state.creds;
  }

  async getKeys(
    type: string,
    ids: string[],
  ): Promise<Record<string, unknown>> {
    const bucket = this.state.keys[type] ?? {};
    const result: Record<string, unknown> = {};
    for (const id of ids) {
      if (bucket[id] !== undefined) result[id] = bucket[id];
    }
    return result;
  }

  async setKeys(
    update: Record<string, Record<string, unknown>>,
  ): Promise<void> {
    for (const [type, entries] of Object.entries(update)) {
      const bucket = this.state.keys[type] ?? (this.state.keys[type] = {});
      for (const [id, value] of Object.entries(entries)) {
        if (value === null || value === undefined) {
          delete bucket[id];
        } else {
          bucket[id] = value;
        }
      }
    }
    this.markDirty();
  }

  /** Baileys mutates creds in place, so only a flag is needed here. */
  saveCreds(): void {
    this.markDirty();
  }

  private markDirty(): void {
    this.dirty = true;
    this.scheduleFlush();
  }

  private scheduleFlush(): void {
    if (this.closed || this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flush().catch((error) => {
        console.error(
          `[whatsapp] failed to persist auth state: ${
            error instanceof Error ? error.message : "unknown error"
          }`,
        );
      });
    }, FLUSH_DELAY_MS);
    this.flushTimer.unref?.();
  }

  async flush(): Promise<void> {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (!this.dirty) {
      await this.writing;
      return;
    }

    this.dirty = false;
    const plaintext = JSON.stringify(this.state, this.codec.replacer);
    const encrypted = encryptSessionData(plaintext);
    const task = this.writing.then(() =>
      this.storage.save(encrypted, WHATSAPP_ENCRYPTION_VERSION),
    );
    this.writing = task.catch(() => undefined);

    try {
      await task;
    } catch (error) {
      this.dirty = true;
      throw error;
    }

    if (this.dirty && !this.closed) this.scheduleFlush();
  }

  /** Flush remaining updates and forget the session (logout/unlink). */
  async clear(): Promise<void> {
    this.closed = true;
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    await this.writing;
    await this.storage.remove();
  }

  /** Flush pending updates without deleting the session (shutdown). */
  async close(): Promise<void> {
    this.closed = true;
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.dirty) {
      const plaintext = JSON.stringify(this.state, this.codec.replacer);
      const encrypted = encryptSessionData(plaintext);
      const task = this.writing.then(() =>
        this.storage.save(encrypted, WHATSAPP_ENCRYPTION_VERSION),
      );
      this.writing = task.catch(() => undefined);
      this.dirty = false;
      await task;
    } else {
      await this.writing;
    }
  }
}
