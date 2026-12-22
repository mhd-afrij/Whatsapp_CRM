import { DEFAULT_ORGANIZATION_ID, WhatsAppRepository } from "./whatsapp.repository";
import type {
  WhatsAppAccountRecord,
  WhatsAppMessageRecord,
} from "./whatsapp.types";

const OWNER = "user-owner";
const OTHER = "user-other";

function account(id: string, userId = OWNER): WhatsAppAccountRecord {
  const now = new Date().toISOString();
  return {
    id,
    userId,
    name: "Line",
    phoneNumber: null,
    status: "DISCONNECTED",
    isDefault: false,
    lastConnectedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

function message(
  accountId: string,
  messageId: string,
  timestamp: string,
): WhatsAppMessageRecord {
  return {
    id: `record-${messageId}`,
    accountId,
    contactId: null,
    remoteJid: "94770000000@s.whatsapp.net",
    messageId,
    direction: "inbound",
    messageType: "text",
    content: messageId,
    mediaUrl: null,
    status: "received",
    timestamp,
  };
}

describe("WhatsAppRepository (memory)", () => {
  it("scopes accounts to their owner", async () => {
    const repo = new WhatsAppRepository();
    await repo.createAccount(account("a1"));
    await repo.createAccount(account("a2", OTHER));

    expect((await repo.listAccounts(OWNER)).map((row) => row.id)).toEqual([
      "a1",
    ]);
    expect(await repo.findAccount("a2", OWNER)).toBeNull();
    expect(await repo.findAccount("a2", OTHER)).not.toBeNull();
    expect(await repo.updateAccount("a2", OWNER, { name: "x" })).toBeNull();
    expect(await repo.deleteAccount("a2", OWNER)).toBe(false);
  });

  it("dedupes messages by account and provider message id", async () => {
    const repo = new WhatsAppRepository();
    await repo.createAccount(account("m1"));

    expect(
      await repo.insertMessage(message("m1", "msg-1", "2026-01-01T00:00:01Z")),
    ).toBe(true);
    expect(
      await repo.insertMessage(message("m1", "msg-1", "2026-01-01T00:00:01Z")),
    ).toBe(false);
    // Same message id on another account is a different message.
    await repo.createAccount(account("m2"));
    expect(
      await repo.insertMessage(message("m2", "msg-1", "2026-01-01T00:00:02Z")),
    ).toBe(true);
  });

  it("tracks local ids until the provider id arrives", async () => {
    const repo = new WhatsAppRepository();
    await repo.createAccount(account("s1"));
    const local = message("s1", "local:1", "2026-01-01T00:00:03Z");
    await repo.insertMessage(local);

    const updated = await repo.updateMessage("s1", local.id, {
      messageId: "provider-1",
      status: "sent",
    });
    expect(updated?.messageId).toBe("provider-1");
    expect(updated?.status).toBe("sent");

    const receipt = await repo.updateMessageStatus(
      "s1",
      "provider-1",
      "delivered",
    );
    expect(receipt?.status).toBe("delivered");
  });

  it("updates chat timestamps and clamps unread counts", async () => {
    const repo = new WhatsAppRepository();
    await repo.createAccount(account("c1"));

    await repo.touchChat("c1", "jid@s.whatsapp.net", {
      lastMessageId: "m1",
      lastMessageAt: "2026-01-01T00:00:01Z",
      unreadDelta: 2,
    });
    const chat = await repo.touchChat("c1", "jid@s.whatsapp.net", {
      lastMessageId: "m2",
      lastMessageAt: "2026-01-01T00:00:05Z",
      unreadDelta: 1,
    });
    expect(chat.unreadCount).toBe(3);
    expect(chat.lastMessageId).toBe("m2");

    await repo.touchChat("c1", "jid@s.whatsapp.net", {
      lastMessageId: "m2",
      lastMessageAt: "2026-01-01T00:00:05Z",
      unreadDelta: -10,
    });
    expect((await repo.listChats("c1", OWNER))[0]?.unreadCount).toBe(0);
  });

  it("cascades deletes to messages and chats", async () => {
    const repo = new WhatsAppRepository();
    await repo.createAccount(account("d1"));
    await repo.insertMessage(message("d1", "keepme", "2026-01-01T00:00:01Z"));
    await repo.touchChat("d1", "jid@s.whatsapp.net", {
      lastMessageId: "keepme",
      lastMessageAt: "2026-01-01T00:00:01Z",
      unreadDelta: 1,
    });

    expect(await repo.deleteAccount("d1", OWNER)).toBe(true);
    expect(await repo.listChats("d1", OWNER)).toEqual([]);

    // The dedupe key was cleared with the account.
    await repo.createAccount(account("d1"));
    expect(
      await repo.insertMessage(message("d1", "keepme", "2026-01-01T00:00:02Z")),
    ).toBe(true);
  });

  it("assigns default organizationId and throws when Supabase persistence fails", async () => {
    const repo = new WhatsAppRepository();
    const created = await repo.createAccount(account("org-check"));
    expect(created.organizationId).toBe(DEFAULT_ORGANIZATION_ID);

    const upsertMock = jest.fn().mockResolvedValue({
      error: { message: "not-null violation" },
    });
    jest
      .spyOn(repo as unknown as { db: () => unknown }, "db")
      .mockReturnValue({
        from: () => ({ upsert: upsertMock }),
      });

    await expect(repo.createAccount(account("fail-db"))).rejects.toThrow(
      "Failed to persist WhatsApp account",
    );
    expect(upsertMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "fail-db",
        organization_id: DEFAULT_ORGANIZATION_ID,
      }),
    );
  });

  it("unifies @lid and phone JIDs into a single chat without duplicates", async () => {
    const repo = new WhatsAppRepository();
    await repo.createAccount(account("dedupe-acc"));

    const lidChat = await repo.touchChat("dedupe-acc", "200179969994877@lid", {
      resolvedPhone: "94765655026",
      lidJid: "200179969994877@lid",
      chatName: "Mr Blvck",
      unreadDelta: 1,
    });
    const phoneChat = await repo.touchChat("dedupe-acc", "94765655026@s.whatsapp.net", {
      lastMessageId: "out-1",
      lastMessageAt: "2026-01-01T00:00:10Z",
    });

    expect(phoneChat.id).toBe(lidChat.id);
    expect((await repo.listChats("dedupe-acc", OWNER)).length).toBe(1);
  });
});
