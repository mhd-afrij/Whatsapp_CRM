/* eslint-disable @typescript-eslint/no-explicit-any */
import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";

import { crmRepository } from "../../db/crm.repository";
import { AppError } from "../auth/errors";
import {
  WhatsAppAuthStore,
  type AuthStatePersistence,
} from "./whatsapp.auth-store";
import {
  InMemoryAccountLockProvider,
  type AccountLockProvider,
} from "./whatsapp.lock";
import {
  whatsappRepository,
  type ChatListOptions,
  type MessageListOptions,
} from "./whatsapp.repository";
import { DEFAULT_ORGANIZATION_ID } from "../settings/settings.service";
import { whatsappMediaService } from "./whatsapp-media.service";
import { webmToOggOpus } from "./webm-to-ogg";
import { normalizePhoneDigits } from "./phone";
import {
  formatPhoneDisplay,
  parseBaileysMessage,
  resolveDisplayName,
} from "./whatsapp-message-parser";
import type {
  WhatsAppAccountRecord,
  WhatsAppChatRecord,
  WhatsAppConnectionStatus,
  WhatsAppMessageRecord,
} from "./whatsapp.types";

interface AccountRuntime {
  account: WhatsAppAccountRecord;
  socket: any | null;
  store: WhatsAppAuthStore | null;
  qrCode: string | null;
  qrExpiresAt: number | null;
  qrTimer: NodeJS.Timeout | null;
  reconnectAttempts: number;
  reconnectTimer: NodeJS.Timeout | null;
  stopping: boolean;
}

interface ConnectionUpdate {
  connection?: string;
  lastDisconnect?: { error?: { output?: { statusCode?: number } } };
  qr?: string;
}

interface MessagesUpsertPayload {
  type?: string;
  messages?: any[];
}

interface IncomingMessageShape {
  key?: {
    id?: string;
    remoteJid?: string;
    remoteJidAlt?: string;
    participant?: string;
    fromMe?: boolean;
  };
  pushName?: string;
  message?: any;
  messageTimestamp?: number | { toNumber?: () => number } | LongLike;
}

interface LongLike {
  toNumber?: () => number;
  toString: () => string;
}

const MAX_RECONNECT_ATTEMPTS = 5;
const QR_TTL_MS = 60_000;
const RESTORE_CONCURRENCY = 3;

const RECEIPT_STATUSES: Record<number, string> = {
  0: "failed",
  1: "pending",
  2: "sent",
  3: "delivered",
  4: "read",
  5: "read",
};

function receiptEpochToIso(raw: unknown): string | undefined {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return undefined;
  const ms = num > 1_000_000_000_000 ? num : num * 1000;
  return new Date(ms).toISOString();
}

function phoneFromJid(jid: string): string {
  return (jid.split("@")[0] ?? "").split(":")[0]?.replace(/\D/g, "") ?? "";
}

function toJid(to: string): string {
  if (to.includes("@")) {
    if (to.endsWith("@g.us") || to.endsWith("@lid")) return to;
    const digits = normalizePhoneDigits(to);
    return digits ? `${digits}@s.whatsapp.net` : to;
  }
  const digits = normalizePhoneDigits(to);
  return `${digits || to.replace(/\D/g, "")}@s.whatsapp.net`;
}

function timestampOf(message: IncomingMessageShape): string {
  const raw = message.messageTimestamp;
  if (raw === undefined || raw === null) return new Date().toISOString();
  if (typeof raw === "number") {
    return new Date(raw * 1000).toISOString();
  }
  if (typeof raw === "object" && typeof raw.toNumber === "function") {
    return new Date(raw.toNumber() * 1000).toISOString();
  }
  const parsed = Number(raw.toString());
  return Number.isFinite(parsed)
    ? new Date(parsed * 1000).toISOString()
    : new Date().toISOString();
}

/**
 * Manages independent @whiskeysockets/baileys sockets per WhatsApp account.
 *
 * Deployment constraint: exactly one server instance may own an account.
 * There is no distributed lock, so horizontal scaling would open competing
 * sockets for the same session.
 */
export class WhatsAppManager extends EventEmitter {
  private readonly runtimes = new Map<string, AccountRuntime>();
  private readonly locks = new Map<string, Promise<unknown>>();
  private readonly idempotencyMap = new Map<string, WhatsAppMessageRecord>();
  private readonly accountLockProvider: AccountLockProvider =
    new InMemoryAccountLockProvider();
  private readonly groupSubjectCache = new Map<string, string>();
  private initialized = false;
  private shuttingDown = false;

  getAccountLockProvider(): AccountLockProvider {
    return this.accountLockProvider;
  }

  private runExclusive<T>(
    accountId: string,
    task: () => Promise<T>,
  ): Promise<T> {
    const previous = this.locks.get(accountId) ?? Promise.resolve();
    const next = previous.then(task, task);
    this.locks.set(
      accountId,
      next.catch(() => undefined),
    );
    return next;
  }

  private createRuntime(account: WhatsAppAccountRecord): AccountRuntime {
    return {
      account,
      socket: null,
      store: null,
      qrCode: null,
      qrExpiresAt: null,
      qrTimer: null,
      reconnectAttempts: 0,
      reconnectTimer: null,
      stopping: false,
    };
  }

  private persistenceFor(accountId: string): AuthStatePersistence {
    return {
      load: () => whatsappRepository.getSession(accountId),
      save: (encrypted, version) =>
        whatsappRepository.saveSession(accountId, encrypted, version),
      remove: () => whatsappRepository.deleteSession(accountId),
    };
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    let accounts: WhatsAppAccountRecord[];
    try {
      accounts = await whatsappRepository.listAllAccounts();
    } catch (error) {
      console.error(
        `[whatsapp] startup restore aborted: ${
          error instanceof Error ? error.message : "unknown error"
        }`,
      );
      return;
    }

    for (const account of accounts) {
      this.runtimes.set(
        account.id,
        this.createRuntime({ ...account, status: "DISCONNECTED" }),
      );
    }

    const queue = accounts.filter(
      (account) => account.status !== "LOGGED_OUT",
    );
    let cursor = 0;
    const worker = async (): Promise<void> => {
      for (;;) {
        const account = queue[cursor];
        cursor += 1;
        if (!account) return;
        const runtime = this.runtimes.get(account.id);
        if (runtime) await this.restoreRuntime(runtime);
      }
    };

    await Promise.all(
      Array.from(
        { length: Math.min(RESTORE_CONCURRENCY, queue.length) },
        () => worker(),
      ),
    );
  }

  private async restoreRuntime(runtime: AccountRuntime): Promise<void> {
    try {
      const session = await whatsappRepository.getSession(runtime.account.id);
      if (!session) {
        await this.setStatus(runtime, "DISCONNECTED");
        return;
      }
      await this.connectLocked(runtime);
    } catch (error) {
      await this.failRuntime(runtime, error);
    }
  }

  getHealth(): {
    initialized: boolean;
    accounts: number;
    connected: number;
    qrPending: number;
    errored: number;
  } {
    let connected = 0;
    let qrPending = 0;
    let errored = 0;
    for (const runtime of this.runtimes.values()) {
      if (runtime.account.status === "CONNECTED") connected += 1;
      if (runtime.account.status === "QR_REQUIRED") qrPending += 1;
      if (runtime.account.status === "ERROR") errored += 1;
    }
    return {
      initialized: this.initialized,
      accounts: this.runtimes.size,
      connected,
      qrPending,
      errored,
    };
  }

  async listAccountsForUser(
    userId: string,
  ): Promise<WhatsAppAccountRecord[]> {
    return whatsappRepository.listAccounts(userId);
  }

  async getAccountForUser(
    accountId: string,
    userId: string,
  ): Promise<WhatsAppAccountRecord | null> {
    return whatsappRepository.findAccount(accountId, userId);
  }

  async requestPairingCode(
    accountId: string,
    userId: string,
    phoneNumber: string,
  ): Promise<string> {
    const cleaned = phoneNumber.replace(/\D/g, "");
    if (!cleaned || cleaned.length < 8) {
      throw new AppError(400, "invalid_phone", "Valid international phone number is required");
    }
    const account = await this.connectAccount(accountId, userId);
    if (!account) {
      throw new AppError(404, "not_found", "WhatsApp account not found");
    }
    const runtime = this.runtimes.get(accountId);
    if (!runtime?.socket) {
      throw new AppError(400, "socket_not_ready", "WhatsApp socket is not ready yet");
    }
    if (typeof runtime.socket.requestPairingCode !== "function") {
      throw new AppError(400, "unsupported", "Pairing code not supported by socket");
    }
    const code = await runtime.socket.requestPairingCode(cleaned);
    return String(code);
  }

  async createAccount(
    userId: string,
    name: string,
    isDefault = false,
  ): Promise<WhatsAppAccountRecord> {
    const isAdmin = await whatsappRepository.isAdminUser(userId);
    let effectiveDefault = isDefault;
    if (isAdmin && !effectiveDefault) {
      const all = await whatsappRepository.listAllAccounts();
      const hasSharedDefault = all.some((a) => a.isDefault);
      if (!hasSharedDefault) {
        effectiveDefault = true;
      }
    }

    if (effectiveDefault) {
      const existing = await whatsappRepository.listAccounts(userId);
      await Promise.all(
        existing
          .filter((account) => account.isDefault)
          .map((account) =>
            whatsappRepository.updateAccount(account.id, userId, {
              isDefault: false,
            }),
          ),
      );
    }

    const now = new Date().toISOString();
    const account: WhatsAppAccountRecord = {
      id: randomUUID(),
      userId,
      name,
      phoneNumber: null,
      status: "DISCONNECTED",
      isDefault: effectiveDefault,
      lastConnectedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    await whatsappRepository.createAccount(account);
    await whatsappRepository.recordEvent(account.id, "account.created", {
      name: account.name,
    });
    await crmRepository.addAuditLog(
      "WA",
      `Created WhatsApp account (${account.name})`,
      `Account ${account.id} by user ${userId}`,
      "WhatsApp",
    );
    this.runtimes.set(account.id, this.createRuntime(account));
    this.emit("whatsapp:account:created", {
      accountId: account.id,
      userId,
      account,
    });
    return account;
  }

  async updateAccount(
    accountId: string,
    userId: string,
    updates: { name?: string; isDefault?: boolean },
  ): Promise<WhatsAppAccountRecord | null> {
    if (updates.isDefault === true) {
      const existingList = await whatsappRepository.listAccounts(userId);
      await Promise.all(
        existingList
          .filter((acc) => acc.id !== accountId && acc.isDefault)
          .map((acc) =>
            whatsappRepository.updateAccount(acc.id, userId, {
              isDefault: false,
            }),
          ),
      );
    }

    const updated = await whatsappRepository.updateAccount(
      accountId,
      userId,
      updates,
    );
    if (!updated) return null;

    const runtime = this.runtimes.get(accountId);
    if (runtime) {
      runtime.account.name = updated.name;
      runtime.account.isDefault = updated.isDefault;
      runtime.account.updatedAt = updated.updatedAt;
    }

    this.emit("whatsapp:account:updated", {
      accountId,
      userId,
      account: updated,
    });
    return updated;
  }

  async deleteAccount(accountId: string, userId: string): Promise<boolean> {
    return this.runExclusive(accountId, async () => {
      const manageable = await whatsappRepository.canManageAccount(accountId, userId);
      if (!manageable) return false;
      const runtime = await this.ensureRuntime(accountId, userId);
      if (runtime) await this.stopRuntime(runtime);

      const deleted = await whatsappRepository.deleteAccount(
        accountId,
        userId,
      );
      if (!deleted) return false;

      this.runtimes.delete(accountId);
      await crmRepository.addAuditLog(
        "WA",
        `Deleted WhatsApp account (${accountId})`,
        `Removed by user ${userId}`,
        "WhatsApp",
      );
      this.emit("whatsapp:account:deleted", { accountId, userId });
      return true;
    });
  }

  getQrState(
    accountId: string,
    userId: string,
  ): {
    qr: string | null;
    expiresAt: string | null;
    status: WhatsAppConnectionStatus;
  } | null {
    const runtime = this.runtimes.get(accountId);
    if (!runtime || runtime.account.userId !== userId) return null;

    if (runtime.qrExpiresAt && Date.now() >= runtime.qrExpiresAt) {
      this.clearQr(runtime);
    }

    return {
      qr: runtime.qrCode,
      expiresAt: runtime.qrExpiresAt
        ? new Date(runtime.qrExpiresAt).toISOString()
        : null,
      status: runtime.account.status,
    };
  }

  async connectAccount(
    accountId: string,
    userId: string,
  ): Promise<WhatsAppAccountRecord | null> {
    return this.runExclusive(accountId, async () => {
      const manageable = await whatsappRepository.canManageAccount(accountId, userId);
      if (!manageable) return null;
      const runtime = await this.ensureRuntime(accountId, userId);
      if (!runtime) return null;
      // A manual connect starts a fresh retry budget; the automatic
      // reconnect path below keeps counting.
      runtime.reconnectAttempts = 0;
      return this.connectLocked(runtime);
    });
  }

  private async connectLocked(
    runtime: AccountRuntime,
  ): Promise<WhatsAppAccountRecord> {
    // One socket per account: never open a second one (e.g. while a QR is
    // showing) just because the user clicked Connect again.
    if (runtime.socket) {
      return runtime.account;
    }

    const lock = await this.accountLockProvider.acquire(runtime.account.id);
    if (!lock) {
      return runtime.account;
    }

    runtime.stopping = false;
    if (runtime.reconnectTimer) {
      clearTimeout(runtime.reconnectTimer);
      runtime.reconnectTimer = null;
    }
    await this.setStatus(runtime, "CONNECTING");

    try {
      // Baileys is ESM-only while the API is CommonJS, so load it lazily.
      const baileys: any = await import("@whiskeysockets/baileys");
      const makeWASocket = baileys.default ?? baileys.makeWASocket;
      if (typeof makeWASocket !== "function") {
        throw new Error("Baileys socket factory is unavailable");
      }
      const { DisconnectReason, BufferJSON, initAuthCreds } = baileys;

      const store = await WhatsAppAuthStore.open(
        this.persistenceFor(runtime.account.id),
        BufferJSON,
        initAuthCreds,
      );
      runtime.store = store;

      const socket = makeWASocket({
        auth: {
          creds: store.creds,
          keys: {
            get: (type: string, ids: string[]) => store.getKeys(type, ids),
            set: (data: Record<string, Record<string, any | null>>) =>
              store.setKeys(data),
          },
        },
        printQRInTerminal: false,
      });
      runtime.socket = socket;

      socket.ev.on("creds.update", () => {
        store.saveCreds();
        void store.flush().catch((err) => {
          console.error(
            `[whatsapp] failed to flush credentials for ${runtime.account.id}: ${
              err instanceof Error ? err.message : "unknown error"
            }`,
          );
        });
      });
      socket.ev.on("connection.update", (update: ConnectionUpdate) => {
        void this.handleConnectionUpdate(
          runtime,
          socket,
          update,
          DisconnectReason,
        );
      });
      socket.ev.on("messages.upsert", (payload: MessagesUpsertPayload) => {
        void this.handleMessagesUpsert(runtime, payload);
      });
      socket.ev.on("messages.update", (updates: any[]) => {
        void this.handleMessagesUpdate(runtime, updates);
      });
      socket.ev.on("message-receipt.update", (receipts: any[]) => {
        void this.handleReceiptUpdate(runtime, receipts);
      });
      socket.ev.on(
        "messaging-history.set",
        (payload: { chats?: any[]; contacts?: any[]; messages?: any[] }) => {
          void this.handleHistorySync(runtime, payload);
        },
      );

      return runtime.account;
    } catch (error) {
      await this.failRuntime(runtime, error);
      return runtime.account;
    } finally {
      await lock.release();
    }
  }

  async disconnectAccount(
    accountId: string,
    userId: string,
  ): Promise<boolean> {
    return this.runExclusive(accountId, async () => {
      const manageable = await whatsappRepository.canManageAccount(accountId, userId);
      if (!manageable) return false;
      const runtime = await this.ensureRuntime(accountId, userId);
      if (!runtime) return false;
      await this.stopRuntime(runtime);
      await this.setStatus(runtime, "DISCONNECTED");
      this.emit("whatsapp:account:disconnected", {
        accountId,
        userId,
        reason: "manual",
      });
      return true;
    });
  }

  /** Explicit unlink: disconnect and discard the saved session. */
  async unlinkAccount(accountId: string, userId: string): Promise<boolean> {
    return this.runExclusive(accountId, async () => {
      const manageable = await whatsappRepository.canManageAccount(accountId, userId);
      if (!manageable) return false;
      const runtime = await this.ensureRuntime(accountId, userId);
      if (!runtime) return false;
      await this.stopRuntime(runtime, { clearSession: true });
      await this.setStatus(runtime, "DISCONNECTED");
      await whatsappRepository.recordEvent(accountId, "account.unlinked", {});
      await crmRepository.addAuditLog(
        "WA",
        `Unlinked WhatsApp session (${accountId})`,
        `Unlinked by user ${userId}`,
        "WhatsApp",
      );
      this.emit("whatsapp:account:disconnected", {
        accountId,
        userId,
        reason: "unlinked",
      });
      return true;
    });
  }

  async sendTextMessage(
    accountId: string,
    userId: string,
    to: string,
    text: string,
    options: {
      idempotencyKey?: string;
      queueIfOffline?: boolean;
      quotedMessageId?: string;
      quotedContent?: string;
      quotedFromMe?: boolean;
    } = {},
  ): Promise<WhatsAppMessageRecord> {
    if (options.idempotencyKey) {
      const cacheKey = `${accountId}:${options.idempotencyKey}`;
      const existing = this.idempotencyMap.get(cacheKey);
      if (existing) {
        return existing;
      }
    }

    const runtime = await this.ensureRuntime(accountId, userId);
    if (!runtime) {
      throw new AppError(404, "not_found", "Account not found");
    }

    let jid = toJid(to);
    if (jid.endsWith("@lid")) {
      const resolved = await whatsappRepository.resolveLidPhone(accountId, jid);
      if (resolved) {
        jid = `${normalizePhoneDigits(resolved)}@s.whatsapp.net`;
      }
    }
    const contactId = !jid.endsWith("@lid") && !jid.endsWith("@g.us")
      ? await whatsappRepository.findContactIdByPhone(phoneFromJid(jid))
      : null;

    if (!runtime.socket || runtime.account.status !== "CONNECTED") {
      if (!options.queueIfOffline) {
        throw new AppError(
          409,
          "not_connected",
          "WhatsApp account is not connected",
        );
      }

      const queuedId = randomUUID();
      const queuedRecord: WhatsAppMessageRecord = {
        id: queuedId,
        accountId,
        contactId,
        remoteJid: jid,
        messageId: `queued:${queuedId}`,
        direction: "outbound",
        messageType: "text",
        content: text,
        mediaUrl: null,
        status: "queued",
        timestamp: new Date().toISOString(),
      };
      await whatsappRepository.insertMessage(queuedRecord);
      await whatsappRepository.enqueueOutbox({
        accountId,
        contactId,
        recipient: jid,
        messageType: "text",
        payload: {
          text,
          recordId: queuedId,
          userId,
          ...(options.idempotencyKey
            ? { idempotencyKey: options.idempotencyKey }
            : {}),
        },
        status: "pending",
        attempts: 0,
        nextRetryAt: new Date().toISOString(),
      });
      if (options.idempotencyKey) {
        this.idempotencyMap.set(
          `${accountId}:${options.idempotencyKey}`,
          queuedRecord,
        );
      }
      this.emit("whatsapp:message:updated", {
        accountId,
        userId,
        message: queuedRecord,
      });
      return queuedRecord;
    }

    const recordId = randomUUID();
    const record: WhatsAppMessageRecord = {
      id: recordId,
      accountId,
      contactId,
      remoteJid: jid,
      messageId: `local:${recordId}`,
      direction: "outbound",
      messageType: "text",
      content: text,
      mediaUrl: null,
      status: "sending",
      timestamp: new Date().toISOString(),
      ...(options.quotedMessageId
        ? { quotedMessageId: options.quotedMessageId }
        : {}),
      ...(options.quotedContent
        ? { quotedContent: options.quotedContent }
        : {}),
    };
    await whatsappRepository.insertMessage(record);

    try {
      const sendOpts = options.quotedMessageId
        ? {
            quoted: {
              key: {
                remoteJid: jid,
                fromMe: Boolean(options.quotedFromMe),
                id: options.quotedMessageId,
              },
              message: {
                conversation: options.quotedContent || "",
              },
            },
          }
        : undefined;
      const sent = await runtime.socket.sendMessage(jid, { text }, sendOpts);
      const providerId =
        typeof sent?.key?.id === "string" && sent.key.id
          ? sent.key.id
          : record.messageId;
      const updated = await whatsappRepository.updateMessage(
        accountId,
        recordId,
        { messageId: providerId, status: "sent" },
      );
      const message = updated ?? {
        ...record,
        messageId: providerId,
        status: "sent",
      };

      if (options.idempotencyKey) {
        this.idempotencyMap.set(
          `${accountId}:${options.idempotencyKey}`,
          message,
        );
      }

      const chat = await whatsappRepository.touchChat(accountId, jid, {
        lastMessageId: message.messageId,
        lastMessageAt: message.timestamp,
        unreadDelta: 0,
        contactId,
      });
      this.emit("whatsapp:message:sent", { accountId, userId, message });
      this.emit("whatsapp:chat:updated", { accountId, userId, chat });
      return message;
    } catch (error) {
      const failed = await whatsappRepository
        .updateMessage(accountId, recordId, { status: "failed" })
        .catch(() => null);
      this.emit("whatsapp:message:updated", {
        accountId,
        userId,
        message: failed ?? { ...record, status: "failed" },
      });
      console.error(
        `[whatsapp] send failed for account ${accountId}: ${
          error instanceof Error ? error.message : "unknown error"
        }`,
      );
      throw new AppError(502, "send_failed", "Failed to send WhatsApp message");
    }
  }

  async reactToMessage(
    accountId: string,
    userId: string,
    remoteJid: string,
    targetMessageId: string,
    emoji: string,
    fromMe: boolean,
  ): Promise<void> {
    const runtime = await this.ensureRuntime(accountId, userId);
    if (!runtime || !runtime.socket || runtime.account.status !== "CONNECTED") {
      throw new AppError(409, "not_connected", "WhatsApp account is not connected");
    }
    let jid = toJid(remoteJid);
    if (jid.endsWith("@lid")) {
      const resolved = await whatsappRepository.resolveLidPhone(accountId, jid);
      if (resolved) jid = `${normalizePhoneDigits(resolved)}@s.whatsapp.net`;
    }
    await runtime.socket.sendMessage(jid, {
      react: {
        text: emoji,
        key: { remoteJid: jid, fromMe, id: targetMessageId },
      },
    });
  }

  async deleteMessage(
    accountId: string,
    userId: string,
    remoteJid: string,
    targetMessageId: string,
    scope: "everyone" | "me",
    fromMe: boolean,
  ): Promise<WhatsAppMessageRecord | null> {
    const runtime = await this.ensureRuntime(accountId, userId);
    if (!runtime) {
      throw new AppError(404, "not_found", "Account not found");
    }
    let jid = toJid(remoteJid);
    if (jid.endsWith("@lid")) {
      const resolved = await whatsappRepository.resolveLidPhone(accountId, jid);
      if (resolved) jid = `${normalizePhoneDigits(resolved)}@s.whatsapp.net`;
    }
    if (scope === "everyone") {
      if (!runtime.socket || runtime.account.status !== "CONNECTED") {
        throw new AppError(409, "not_connected", "WhatsApp account is not connected");
      }
      await runtime.socket.sendMessage(jid, {
        delete: { remoteJid: jid, fromMe, id: targetMessageId },
      });
    }
    const updated = await whatsappRepository.markMessageDeleted(
      accountId,
      targetMessageId,
    );
    if (updated) {
      this.emit("whatsapp:message:updated", {
        accountId,
        userId,
        message: updated,
        status: updated.status,
      });
    }
    return updated;
  }

  async sendMediaMessage(
    accountId: string,
    userId: string,
    to: string,
    params: {
      messageType: "image" | "video" | "audio" | "voice" | "document";
      buffer: Buffer;
      mimeType: string;
      fileName: string;
      caption?: string | undefined;
      mediaUrl?: string | null;
    },
  ): Promise<WhatsAppMessageRecord> {
    const runtime = await this.ensureRuntime(accountId, userId);
    if (!runtime) {
      throw new AppError(404, "not_found", "Account not found");
    }
    if (!runtime.socket || runtime.account.status !== "CONNECTED") {
      throw new AppError(
        409,
        "not_connected",
        "WhatsApp account is not connected",
      );
    }

    let jid = toJid(to);
    if (jid.endsWith("@lid")) {
      const resolved = await whatsappRepository.resolveLidPhone(accountId, jid);
      if (resolved) {
        jid = `${normalizePhoneDigits(resolved)}@s.whatsapp.net`;
      }
    }
    const contactId =
      !jid.endsWith("@lid") && !jid.endsWith("@g.us")
        ? await whatsappRepository.findContactIdByPhone(phoneFromJid(jid))
        : null;

    const defaultContent =
      params.messageType === "voice"
        ? "Voice note"
        : params.messageType === "audio"
          ? "Audio"
          : params.fileName;

    const recordId = randomUUID();
    const record: WhatsAppMessageRecord = {
      id: recordId,
      accountId,
      contactId,
      remoteJid: jid,
      messageId: `local:${recordId}`,
      direction: "outbound",
      messageType: params.messageType,
      content: params.caption?.trim() || defaultContent,
      mediaUrl: params.mediaUrl ?? null,
      status: "sending",
      timestamp: new Date().toISOString(),
    };
    await whatsappRepository.insertMessage(record);

    let outgoingAudioBuffer = params.buffer;
    let outgoingAudioMime = params.mimeType;
    if (params.messageType === "audio" || params.messageType === "voice") {
      if (
        outgoingAudioMime.startsWith("audio/webm") ||
        outgoingAudioMime.startsWith("video/webm")
      ) {
        const ogg = webmToOggOpus(outgoingAudioBuffer);
        if (ogg) {
          outgoingAudioBuffer = ogg;
          outgoingAudioMime = "audio/ogg; codecs=opus";
        }
      } else if (
        params.messageType === "voice" &&
        outgoingAudioMime.startsWith("audio/ogg")
      ) {
        outgoingAudioMime = "audio/ogg; codecs=opus";
      }
    }

    const payload =
      params.messageType === "image"
        ? { image: params.buffer, caption: params.caption || undefined }
        : params.messageType === "video"
          ? { video: params.buffer, caption: params.caption || undefined }
          : params.messageType === "audio" || params.messageType === "voice"
            ? {
                audio: outgoingAudioBuffer,
                mimetype: outgoingAudioMime,
                ptt: params.messageType === "voice",
              }
            : {
                document: params.buffer,
                mimetype: params.mimeType,
                fileName: params.fileName,
                caption: params.caption || undefined,
              };

    try {
      const sent = await runtime.socket.sendMessage(jid, payload);
      const providerId =
        typeof sent?.key?.id === "string" && sent.key.id
          ? sent.key.id
          : record.messageId;
      const updated = await whatsappRepository.updateMessage(
        accountId,
        recordId,
        { messageId: providerId, status: "sent" },
      );
      const message = updated ?? {
        ...record,
        messageId: providerId,
        status: "sent",
      };
      const chat = await whatsappRepository.touchChat(accountId, jid, {
        lastMessageId: message.messageId,
        lastMessageAt: message.timestamp,
        unreadDelta: 0,
        contactId,
      });
      this.emit("whatsapp:message:sent", { accountId, userId, message });
      this.emit("whatsapp:chat:updated", { accountId, userId, chat });
      return message;
    } catch (error) {
      const failed = await whatsappRepository
        .updateMessage(accountId, recordId, { status: "failed" })
        .catch(() => null);
      this.emit("whatsapp:message:updated", {
        accountId,
        userId,
        message: failed ?? { ...record, status: "failed" },
      });
      throw error;
    }
  }

  async flushOutbox(accountId: string, userId: string): Promise<number> {
    const runtime = this.runtimes.get(accountId);
    if (!runtime?.socket || runtime.account.status !== "CONNECTED") {
      return 0;
    }
    const pending = await whatsappRepository.listPendingOutbox(accountId);
    let sentCount = 0;
    for (const item of pending) {
      await whatsappRepository.updateOutbox(accountId, item.id, {
        status: "processing",
      });
      try {
        const text = String(item.payload.text ?? "");
        const recordId = String(item.payload.recordId ?? "");
        const sent = await runtime.socket.sendMessage(item.recipient, { text });
        const providerId =
          typeof sent?.key?.id === "string" && sent.key.id
            ? sent.key.id
            : `outbox:${item.id}`;
        await whatsappRepository.updateOutbox(accountId, item.id, {
          status: "sent",
        });
        if (recordId) {
          const updated = await whatsappRepository.updateMessage(
            accountId,
            recordId,
            { messageId: providerId, status: "sent" },
          );
          if (updated) {
            this.emit("whatsapp:message:sent", {
              accountId,
              userId,
              message: updated,
            });
          }
        }
        sentCount += 1;
      } catch {
        const attempts = item.attempts + 1;
        const failedPermanently = attempts >= 5;
        const backoffMs = Math.min(30_000, 1000 * 2 ** attempts);
        await whatsappRepository.updateOutbox(accountId, item.id, {
          status: failedPermanently ? "failed" : "pending",
          attempts,
          nextRetryAt: failedPermanently
            ? null
            : new Date(Date.now() + backoffMs).toISOString(),
        });
      }
    }
    return sentCount;
  }

  async markChatRead(
    accountId: string,
    userId: string,
    remoteJid: string,
  ): Promise<WhatsAppChatRecord | null> {
    const account = await this.getAccountForUser(accountId, userId);
    if (!account) return null;
    const chat = await whatsappRepository.touchChat(accountId, remoteJid, {
      resetUnread: true,
    });
    this.emit("whatsapp:chat:updated", { accountId, userId, chat });
    return chat;
  }

  async getAccountDetails(accountId: string, userId: string) {
    const account = await this.getAccountForUser(accountId, userId);
    if (!account) return null;
    const [stats, recentEvents] = await Promise.all([
      whatsappRepository.getAccountStats(accountId),
      whatsappRepository.listEvents(accountId, 15),
    ]);
    return {
      account,
      stats,
      recentEvents,
      health: this.getHealth(),
    };
  }

  async listMessages(
    accountId: string,
    userId: string,
    options?: MessageListOptions,
  ): Promise<WhatsAppMessageRecord[]> {
    return whatsappRepository.listMessages(accountId, userId, options);
  }

  async listChats(
    accountId: string,
    userId: string,
    options?: ChatListOptions,
  ): Promise<WhatsAppChatRecord[]> {
    return whatsappRepository.listChats(accountId, userId, options);
  }

  async shutdown(): Promise<void> {
    this.shuttingDown = true;
    await Promise.allSettled(
      [...this.runtimes.values()].map(async (runtime) => {
        runtime.stopping = true;
        if (runtime.reconnectTimer) {
          clearTimeout(runtime.reconnectTimer);
          runtime.reconnectTimer = null;
        }
        this.clearQr(runtime);
        const store = runtime.store;
        runtime.store = null;
        if (store) {
          try {
            await store.close();
          } catch (error) {
            console.error(
              `[whatsapp] shutdown flush failed: ${
                error instanceof Error ? error.message : "unknown error"
              }`,
            );
          }
        }
        if (runtime.socket) {
          try {
            runtime.socket.end(undefined);
          } catch {
            // ignore close errors during shutdown
          }
          runtime.socket = null;
        }
      }),
    );
  }

  private async ensureRuntime(
    accountId: string,
    userId: string,
  ): Promise<AccountRuntime | null> {
    const existing = this.runtimes.get(accountId);
    if (existing) {
      const allowed = await this.getAccountForUser(accountId, userId);
      return allowed ? existing : null;
    }
    const account = await whatsappRepository.findAccount(accountId, userId);
    if (!account) return null;
    const runtime = this.createRuntime(account);
    this.runtimes.set(accountId, runtime);
    return runtime;
  }

  private async handleConnectionUpdate(
    runtime: AccountRuntime,
    socket: any,
    update: ConnectionUpdate,
    disconnectReason: Record<string, number>,
  ): Promise<void> {
    if (runtime.socket !== socket) return;

    if (typeof update.qr === "string" && update.qr) {
      this.handleQr(runtime, update.qr);
    }

    if (update.connection === "open") {
      this.clearQr(runtime);
      runtime.reconnectAttempts = 0;
      const rawId = typeof socket.user?.id === "string" ? socket.user.id : "";
      const phone = rawId ? phoneFromJid(rawId) : "";
      if (phone) runtime.account.phoneNumber = phone;
      runtime.account.lastConnectedAt = new Date().toISOString();
      await this.setStatus(runtime, "CONNECTED");
      this.emit("whatsapp:connection:qr", {
        accountId: runtime.account.id,
        userId: runtime.account.userId,
        qr: null,
        expiresAt: null,
      });
      await whatsappRepository.recordEvent(
        runtime.account.id,
        "connection.open",
        { phoneNumber: phone || null },
      );
      void this.flushOutbox(runtime.account.id, runtime.account.userId).catch(
        () => undefined,
      );
      return;
    }

    if (update.connection !== "close") return;

    const statusCode = update.lastDisconnect?.error?.output?.statusCode;
    const loggedOut = statusCode === disconnectReason?.loggedOut;
    this.clearQr(runtime);

    if (runtime.socket === socket) runtime.socket = null;
    const store = runtime.store;
    runtime.store = null;
    if (store) {
      try {
        if (loggedOut) {
          await store.clear();
        } else {
          await store.close();
        }
      } catch (error) {
        console.error(
          `[whatsapp] failed to persist session during close: ${
            error instanceof Error ? error.message : "unknown error"
          }`,
        );
      }
    }

    if (runtime.stopping || this.shuttingDown) return;

    if (loggedOut) {
      runtime.reconnectAttempts = 0;
      await this.setStatus(runtime, "LOGGED_OUT");
      this.emit("whatsapp:account:disconnected", {
        accountId: runtime.account.id,
        userId: runtime.account.userId,
        reason: "logged_out",
      });
      return;
    }

    this.scheduleReconnect(runtime);
  }

  private handleQr(runtime: AccountRuntime, qr: string): void {
    runtime.qrCode = qr;
    runtime.qrExpiresAt = Date.now() + QR_TTL_MS;
    if (runtime.qrTimer) clearTimeout(runtime.qrTimer);
    runtime.qrTimer = setTimeout(() => {
      runtime.qrTimer = null;
      runtime.qrCode = null;
      runtime.qrExpiresAt = null;
      this.emit("whatsapp:connection:qr", {
        accountId: runtime.account.id,
        userId: runtime.account.userId,
        qr: null,
        expiresAt: null,
      });
    }, QR_TTL_MS);
    runtime.qrTimer.unref?.();

    void this.setStatus(runtime, "QR_REQUIRED");
    this.emit("whatsapp:connection:qr", {
      accountId: runtime.account.id,
      userId: runtime.account.userId,
      qr,
      expiresAt: new Date(runtime.qrExpiresAt).toISOString(),
    });
  }

  private clearQr(runtime: AccountRuntime): void {
    if (runtime.qrTimer) {
      clearTimeout(runtime.qrTimer);
      runtime.qrTimer = null;
    }
    runtime.qrCode = null;
    runtime.qrExpiresAt = null;
  }

  private async resolveChatIdentity(
    runtime: AccountRuntime,
    message: IncomingMessageShape,
    remoteJid: string,
  ): Promise<{
    isGroup: boolean;
    groupSubject: string | null;
    resolvedPhone: string | null;
    lidJid: string | null;
    contactId: string | null;
    chatName: string;
  }> {
    const isGroup = remoteJid.endsWith("@g.us");
    let groupSubject: string | null = null;
    if (isGroup) {
      const cacheKey = `${runtime.account.id}:${remoteJid}`;
      groupSubject = this.groupSubjectCache.get(cacheKey) ?? null;
      if (!groupSubject && typeof runtime.socket?.groupMetadata === "function") {
        try {
          const meta = await runtime.socket.groupMetadata(remoteJid);
          if (typeof meta?.subject === "string" && meta.subject.trim()) {
            const subject = meta.subject.trim();
            groupSubject = subject;
            this.groupSubjectCache.set(cacheKey, subject);
          }
        } catch {
          // Group metadata fetch is best-effort.
        }
      }
      return {
        isGroup: true,
        groupSubject,
        resolvedPhone: null,
        lidJid: null,
        contactId: null,
        chatName: resolveDisplayName({ jid: remoteJid, groupSubject }),
      };
    }

    const isLid = remoteJid.endsWith("@lid");
    let resolvedPhone: string | null = null;
    if (isLid) {
      const altJid = message.key?.remoteJidAlt;
      if (typeof altJid === "string" && !altJid.endsWith("@lid")) {
        resolvedPhone = phoneFromJid(altJid) || null;
        if (resolvedPhone) {
          await whatsappRepository.saveLidMapping(
            runtime.account.id,
            remoteJid,
            altJid,
            resolvedPhone,
          );
        }
      }
      if (!resolvedPhone) {
        const lidMapper = runtime.socket?.signalRepository?.lidMapping;
        if (typeof lidMapper?.getPNForLID === "function") {
          try {
            const pnJid = await lidMapper.getPNForLID(remoteJid);
            if (typeof pnJid === "string" && !pnJid.endsWith("@lid")) {
              resolvedPhone = phoneFromJid(pnJid) || null;
              if (resolvedPhone) {
                await whatsappRepository.saveLidMapping(
                  runtime.account.id,
                  remoteJid,
                  pnJid,
                  resolvedPhone,
                );
              }
            }
          } catch {
            // LID lookup is best-effort.
          }
        }
      }
      if (!resolvedPhone) {
        resolvedPhone = await whatsappRepository.resolveLidPhone(
          runtime.account.id,
          remoteJid,
        );
      }
    } else {
      resolvedPhone = phoneFromJid(remoteJid) || null;
    }

    const contactId = resolvedPhone
      ? await whatsappRepository.findContactIdByPhone(resolvedPhone)
      : null;
    const chatName = resolveDisplayName({
      jid: remoteJid,
      pushName: message.pushName ?? null,
      resolvedPhone: formatPhoneDisplay(resolvedPhone),
    });

    return {
      isGroup: false,
      groupSubject: null,
      resolvedPhone,
      lidJid: isLid ? remoteJid : null,
      contactId,
      chatName,
    };
  }

  private async handleHistorySync(
    runtime: AccountRuntime,
    payload: { chats?: any[]; contacts?: any[]; messages?: any[] },
  ): Promise<void> {
    for (const contact of payload.contacts ?? []) {
      try {
        const lid =
          typeof contact?.lid === "string" && contact.lid.endsWith("@lid")
            ? contact.lid
            : typeof contact?.id === "string" && contact.id.endsWith("@lid")
              ? contact.id
              : null;
        const rawPhone =
          typeof contact?.phoneNumber === "string"
            ? contact.phoneNumber
            : typeof contact?.id === "string" &&
                contact.id.endsWith("@s.whatsapp.net")
              ? phoneFromJid(contact.id)
              : null;
        const digits = rawPhone ? normalizePhoneDigits(rawPhone) : "";
        if (lid && digits.length >= 7) {
          await whatsappRepository.saveLidMapping(
            runtime.account.id,
            lid,
            `${digits}@s.whatsapp.net`,
            digits,
          );
        }
      } catch {
        // Ignore malformed contact entry in history sync.
      }
    }

    const touchedChats = new Map<string, WhatsAppChatRecord>();

    for (const rawChat of payload.chats ?? []) {
      try {
        const remoteJid =
          typeof rawChat?.id === "string" ? rawChat.id : "";
        if (
          !remoteJid ||
          remoteJid === "status@broadcast" ||
          remoteJid.endsWith("@newsletter")
        ) {
          continue;
        }
        let effectiveJid = remoteJid;
        let resolvedPhone: string | null = null;
        const isGroup = remoteJid.endsWith("@g.us");
        if (!isGroup && remoteJid.endsWith("@lid")) {
          const mapped = await whatsappRepository.resolveLidPhone(
            runtime.account.id,
            remoteJid,
          );
          if (mapped) {
            resolvedPhone = mapped;
            effectiveJid = `${normalizePhoneDigits(mapped)}@s.whatsapp.net`;
          }
        } else if (!isGroup && remoteJid.endsWith("@s.whatsapp.net")) {
          resolvedPhone = normalizePhoneDigits(phoneFromJid(remoteJid));
        }

        const rawTs = Number(rawChat?.conversationTimestamp ?? 0);
        const lastMessageAt =
          Number.isFinite(rawTs) && rawTs > 0
            ? new Date(rawTs * 1000).toISOString()
            : new Date().toISOString();
        const chatName =
          typeof rawChat?.name === "string" && rawChat.name.trim()
            ? rawChat.name.trim()
            : resolvedPhone
              ? formatPhoneDisplay(resolvedPhone)
              : null;
        const contactId = resolvedPhone
          ? await whatsappRepository.findContactIdByPhone(resolvedPhone)
          : null;

        const chat = await whatsappRepository.touchChat(
          runtime.account.id,
          effectiveJid,
          {
            lastMessageAt,
            unreadDelta: 0,
            contactId,
            chatName,
            isGroup,
            resolvedPhone,
            lidJid: remoteJid.endsWith("@lid") ? remoteJid : null,
          },
        );
        touchedChats.set(chat.id, chat);
      } catch {
        // Continue syncing remaining chats.
      }
    }

    for (const raw of payload.messages ?? []) {
      const message = raw as IncomingMessageShape;
      const messageId = message.key?.id;
      const remoteJid = message.key?.remoteJid;
      if (!messageId || !remoteJid) continue;
      if (
        remoteJid === "status@broadcast" ||
        remoteJid.endsWith("@newsletter")
      ) {
        continue;
      }

      try {
        const parsed = parseBaileysMessage(message.message);
        if (parsed.skip || parsed.isDeleted || parsed.isEdited) continue;

        const timestamp = timestampOf(message);
        const identity = await this.resolveChatIdentity(
          runtime,
          message,
          remoteJid,
        );
        const effectiveJid =
          !identity.isGroup && identity.resolvedPhone
            ? `${normalizePhoneDigits(identity.resolvedPhone)}@s.whatsapp.net`
            : remoteJid;

        const fromMe = Boolean(message.key?.fromMe);
        const senderJid = fromMe
          ? runtime.account.phoneNumber
            ? `${normalizePhoneDigits(runtime.account.phoneNumber)}@s.whatsapp.net`
            : null
          : (message.key?.participant ?? remoteJid);
        const senderName =
          !fromMe &&
          typeof message.pushName === "string" &&
          message.pushName.trim()
            ? message.pushName.trim()
            : null;

        const record: WhatsAppMessageRecord = {
          id: randomUUID(),
          accountId: runtime.account.id,
          contactId: identity.contactId,
          remoteJid: effectiveJid,
          messageId,
          direction: fromMe ? "outbound" : "inbound",
          messageType: parsed.type,
          content: parsed.content,
          mediaUrl: null,
          status: fromMe ? "sent" : "received",
          timestamp,
          senderJid,
          senderName,
          quotedMessageId: parsed.quotedMessageId ?? null,
          quotedContent: parsed.quotedContent ?? null,
          isEdited: false,
          isDeleted: false,
        };

        const inserted = await whatsappRepository.insertMessage(record);
        if (!inserted) continue;

        const chat = await whatsappRepository.touchChat(
          runtime.account.id,
          effectiveJid,
          {
            lastMessageId: messageId,
            lastMessageAt: timestamp,
            unreadDelta: 0,
            contactId: identity.contactId,
            chatName: identity.chatName,
            isGroup: identity.isGroup,
            resolvedPhone: identity.resolvedPhone,
            lidJid: identity.lidJid,
          },
        );
        touchedChats.set(chat.id, chat);
      } catch {
        // Continue syncing remaining history messages.
      }
    }

    for (const chat of touchedChats.values()) {
      this.emit("whatsapp:chat:updated", {
        accountId: runtime.account.id,
        userId: runtime.account.userId,
        chat,
      });
    }
  }

  private async handleMessagesUpsert(
    runtime: AccountRuntime,
    payload: MessagesUpsertPayload,
  ): Promise<void> {
    for (const raw of payload.messages ?? []) {
      const message = raw as IncomingMessageShape;
      const messageId = message.key?.id;
      const remoteJid = message.key?.remoteJid;
      if (!messageId || !remoteJid) continue;
      if (message.key?.fromMe) continue;
      if (
        remoteJid === "status@broadcast" ||
        remoteJid.endsWith("@newsletter")
      ) {
        continue;
      }

      try {
        const parsed = parseBaileysMessage(message.message);
        if (parsed.skip) continue;

        if (parsed.isDeleted && parsed.deletedTargetId) {
          const deleted = await whatsappRepository.markMessageDeleted(
            runtime.account.id,
            parsed.deletedTargetId,
          );
          if (deleted) {
            this.emit("whatsapp:message:updated", {
              accountId: runtime.account.id,
              userId: runtime.account.userId,
              message: deleted,
              status: deleted.status,
            });
          }
          continue;
        }

        if (parsed.isEdited && parsed.editedTargetId) {
          const edited = await whatsappRepository.markMessageEdited(
            runtime.account.id,
            parsed.editedTargetId,
            parsed.content,
          );
          if (edited) {
            this.emit("whatsapp:message:updated", {
              accountId: runtime.account.id,
              userId: runtime.account.userId,
              message: edited,
              status: edited.status,
            });
          }
          continue;
        }

        const timestamp = timestampOf(message);
        const identity = await this.resolveChatIdentity(
          runtime,
          message,
          remoteJid,
        );
        const senderJid = message.key?.participant ?? remoteJid;
        const senderName =
          typeof message.pushName === "string" && message.pushName.trim()
            ? message.pushName.trim()
            : null;

        const effectiveJid =
          !identity.isGroup && identity.resolvedPhone
            ? `${normalizePhoneDigits(identity.resolvedPhone)}@s.whatsapp.net`
            : remoteJid;

        let mediaUrl: string | null = null;
        if (
          parsed.type === "image" ||
          parsed.type === "video" ||
          parsed.type === "audio" ||
          parsed.type === "voice" ||
          parsed.type === "document" ||
          parsed.type === "sticker"
        ) {
          try {
            const baileys = (await import("@whiskeysockets/baileys")) as any;
            if (typeof baileys.downloadMediaMessage === "function") {
              const buffer = (await baileys.downloadMediaMessage(
                raw,
                "buffer",
                {},
                {
                  logger: console as any,
                  reuploadRequest: runtime.socket?.updateMediaMessage,
                },
              )) as Buffer;
              if (Buffer.isBuffer(buffer) && buffer.length > 0) {
                const mime = parsed.mimeType || "application/octet-stream";
                const savedMedia = await whatsappMediaService.uploadMedia({
                  organizationId:
                    runtime.account.organizationId ?? DEFAULT_ORGANIZATION_ID,
                  accountId: runtime.account.id,
                  chatId: "inbound",
                  userId: runtime.account.userId,
                  fileName: parsed.fileName || `${parsed.type}-${messageId}`,
                  mimeType: mime,
                  buffer,
                });
                mediaUrl = `/api/whatsapp/media/${savedMedia.id}/content`;
              }
            }
          } catch {
            // Best-effort media download; keep message text/type even if download fails.
          }
        }

        const record: WhatsAppMessageRecord = {
          id: randomUUID(),
          accountId: runtime.account.id,
          contactId: identity.contactId,
          remoteJid: effectiveJid,
          messageId,
          direction: "inbound",
          messageType: parsed.type,
          content: parsed.content,
          mediaUrl,
          status: "received",
          timestamp,
          senderJid,
          senderName,
          quotedMessageId: parsed.quotedMessageId ?? null,
          quotedContent: parsed.quotedContent ?? null,
          isEdited: Boolean(parsed.isEdited),
          isDeleted: false,
        };

        const inserted = await whatsappRepository.insertMessage(record);
        if (!inserted) continue;

        const chat = await whatsappRepository.touchChat(
          runtime.account.id,
          effectiveJid,
          {
            lastMessageId: messageId,
            lastMessageAt: timestamp,
            unreadDelta: payload.type === "notify" ? 1 : 0,
            contactId: identity.contactId,
            chatName: identity.chatName,
            isGroup: identity.isGroup,
            resolvedPhone: identity.resolvedPhone,
            lidJid: identity.lidJid,
          },
        );

        this.emit("whatsapp:message:received", {
          accountId: runtime.account.id,
          userId: runtime.account.userId,
          message: record,
        });
        this.emit("whatsapp:chat:updated", {
          accountId: runtime.account.id,
          userId: runtime.account.userId,
          chat,
        });
      } catch (error) {
        console.error(
          `[whatsapp] failed to persist inbound message for account ${
            runtime.account.id
          }: ${error instanceof Error ? error.message : "unknown error"}`,
        );
      }
    }
  }

  private async handleReceiptUpdate(
    runtime: AccountRuntime,
    receipts: any[],
  ): Promise<void> {
    for (const item of receipts ?? []) {
      const messageId = item?.key?.id;
      if (typeof messageId !== "string") continue;
      const rec = item?.receipt;
      const status =
        rec?.readTimestamp || rec?.playedTimestamp
          ? "read"
          : rec?.receiptTimestamp
            ? "delivered"
            : null;
      if (!status) continue;
      const eventTimestamp =
        receiptEpochToIso(rec?.readTimestamp ?? rec?.playedTimestamp) ??
        receiptEpochToIso(rec?.receiptTimestamp);

      try {
        const message = await whatsappRepository.updateMessageStatus(
          runtime.account.id,
          messageId,
          status,
          eventTimestamp,
        );
        if (!message) continue;
        this.emit("whatsapp:message:updated", {
          accountId: runtime.account.id,
          userId: runtime.account.userId,
          message,
          status: message.status,
        });
      } catch (error) {
        console.error(
          `[whatsapp] failed to process receipt update for account ${
            runtime.account.id
          }: ${error instanceof Error ? error.message : "unknown error"}`,
        );
      }
    }
  }

  private async handleMessagesUpdate(
    runtime: AccountRuntime,
    updates: any[],
  ): Promise<void> {
    for (const update of updates ?? []) {
      const messageId = update?.key?.id;
      const numericStatus = update?.update?.status;
      if (typeof messageId !== "string") continue;
      const status =
        typeof numericStatus === "number"
          ? RECEIPT_STATUSES[numericStatus]
          : undefined;
      if (!status) continue;
      const eventTimestamp = receiptEpochToIso(
        update?.update?.messageTimestamp,
      );

      try {
        const message = await whatsappRepository.updateMessageStatus(
          runtime.account.id,
          messageId,
          status,
          eventTimestamp,
        );
        if (!message) continue;
        this.emit("whatsapp:message:updated", {
          accountId: runtime.account.id,
          userId: runtime.account.userId,
          message,
          status: message.status,
        });
      } catch (error) {
        console.error(
          `[whatsapp] failed to persist receipt for account ${
            runtime.account.id
          }: ${error instanceof Error ? error.message : "unknown error"}`,
        );
      }
    }
  }

  private scheduleReconnect(
    runtime: AccountRuntime,
    immediate = false,
  ): void {
    if (runtime.stopping) return;
    if (runtime.reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      void this.setStatus(runtime, "ERROR");
      return;
    }

    runtime.reconnectAttempts += 1;
    void this.setStatus(runtime, "RECONNECTING");
    const delay = immediate
      ? 500
      : Math.min(30_000, 1000 * 2 ** runtime.reconnectAttempts) +
        Math.floor(Math.random() * 500);
    if (runtime.reconnectTimer) clearTimeout(runtime.reconnectTimer);
    runtime.reconnectTimer = setTimeout(() => {
      runtime.reconnectTimer = null;
      void this.runExclusive(runtime.account.id, async () => {
        const current = this.runtimes.get(runtime.account.id);
        if (current && !current.stopping) await this.connectLocked(current);
      }).catch(() => undefined);
    }, delay);
  }

  private async stopRuntime(
    runtime: AccountRuntime,
    options: { clearSession?: boolean } = {},
  ): Promise<void> {
    runtime.stopping = true;
    if (runtime.reconnectTimer) {
      clearTimeout(runtime.reconnectTimer);
      runtime.reconnectTimer = null;
    }
    this.clearQr(runtime);

    const store = runtime.store;
    runtime.store = null;
    if (store) {
      try {
        if (options.clearSession) {
          await store.clear();
        } else {
          await store.close();
        }
      } catch (error) {
        console.error(
          `[whatsapp] failed to flush session before disconnect: ${
            error instanceof Error ? error.message : "unknown error"
          }`,
        );
      }
    }

    if (runtime.socket) {
      try {
        runtime.socket.end(undefined);
      } catch {
        // ignore close errors
      }
      runtime.socket = null;
    }
  }

  private async failRuntime(
    runtime: AccountRuntime,
    error: unknown,
  ): Promise<void> {
    const store = runtime.store;
    runtime.store = null;
    if (store) {
      try {
        await store.close();
      } catch {
        // ignore flush failures while already failing
      }
    }
    runtime.socket = null;
    console.error(
      `[whatsapp] account ${runtime.account.id} connection error: ${
        error instanceof Error ? error.message : "unknown error"
      }`,
    );
    await this.setStatus(runtime, "ERROR");
    this.emit("whatsapp:connection:error", {
      accountId: runtime.account.id,
      userId: runtime.account.userId,
      error: "Failed to initialize the WhatsApp connection",
    });
  }

  private async setStatus(
    runtime: AccountRuntime,
    status: WhatsAppConnectionStatus,
  ): Promise<void> {
    runtime.account.status = status;
    runtime.account.updatedAt = new Date().toISOString();
    this.emit("whatsapp:connection:status", {
      accountId: runtime.account.id,
      userId: runtime.account.userId,
      status,
      phoneNumber: runtime.account.phoneNumber,
    });

    try {
      await whatsappRepository.updateAccount(
        runtime.account.id,
        runtime.account.userId,
        {
          status,
          phoneNumber: runtime.account.phoneNumber,
          lastConnectedAt: runtime.account.lastConnectedAt,
        },
      );
    } catch (error) {
      console.error(
        `[whatsapp] failed to persist status for account ${
          runtime.account.id
        }: ${error instanceof Error ? error.message : "unknown error"}`,
      );
    }
  }
}

export const whatsappManager = new WhatsAppManager();
