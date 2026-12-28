import { WhatsAppRepository } from "./whatsapp.repository";

describe("WhatsApp message delivery and read receipt tracking", () => {
  it("tracks sent -> delivered -> read transitions with timestamps", async () => {
    const repo = new WhatsAppRepository();
    await repo.insertMessage({
      id: "msg-1",
      accountId: "acc-1",
      contactId: null,
      remoteJid: "94765655026@s.whatsapp.net",
      messageId: "wa-msg-1",
      direction: "outbound",
      messageType: "text",
      content: "Hello",
      mediaUrl: null,
      status: "pending",
      timestamp: "2026-12-23T08:00:00.000Z",
    });

    const sent = await repo.updateMessageStatus(
      "acc-1",
      "wa-msg-1",
      "sent",
      "2026-12-23T08:00:05.000Z",
    );
    expect(sent?.status).toBe("sent");
    expect(sent?.sentAt).toBe("2026-12-23T08:00:05.000Z");

    const delivered = await repo.updateMessageStatus(
      "acc-1",
      "wa-msg-1",
      "delivered",
      "2026-12-23T08:00:10.000Z",
    );
    expect(delivered?.status).toBe("delivered");
    expect(delivered?.deliveredAt).toBe("2026-12-23T08:00:10.000Z");

    const read = await repo.updateMessageStatus(
      "acc-1",
      "wa-msg-1",
      "read",
      "2026-12-23T08:01:00.000Z",
    );
    expect(read?.status).toBe("read");
    expect(read?.readAt).toBe("2026-12-23T08:01:00.000Z");
  });

  it("handles duplicate receipts idempotently and never downgrades READ to DELIVERED or SENT", async () => {
    const repo = new WhatsAppRepository();
    await repo.insertMessage({
      id: "msg-2",
      accountId: "acc-1",
      contactId: null,
      remoteJid: "94765655026@s.whatsapp.net",
      messageId: "wa-msg-2",
      direction: "outbound",
      messageType: "text",
      content: "Status check",
      mediaUrl: null,
      status: "sent",
      timestamp: "2026-12-23T08:00:00.000Z",
    });

    await repo.updateMessageStatus(
      "acc-1",
      "wa-msg-2",
      "read",
      "2026-12-23T08:02:00.000Z",
    );

    // Duplicate read with later timestamp preserves original readAt
    const dupRead = await repo.updateMessageStatus(
      "acc-1",
      "wa-msg-2",
      "read",
      "2026-12-23T08:05:00.000Z",
    );
    expect(dupRead?.readAt).toBe("2026-12-23T08:02:00.000Z");

    // Out-of-order delivered / sent / failed must NOT downgrade READ
    const outOfOrderDelivered = await repo.updateMessageStatus(
      "acc-1",
      "wa-msg-2",
      "delivered",
      "2026-12-23T08:03:00.000Z",
    );
    expect(outOfOrderDelivered?.status).toBe("read");

    const outOfOrderSent = await repo.updateMessageStatus(
      "acc-1",
      "wa-msg-2",
      "sent",
      "2026-12-23T08:04:00.000Z",
    );
    expect(outOfOrderSent?.status).toBe("read");

    const outOfOrderFailed = await repo.updateMessageStatus(
      "acc-1",
      "wa-msg-2",
      "failed",
    );
    expect(outOfOrderFailed?.status).toBe("read");
  });

  it("returns null for unknown message IDs and isolates multiple WhatsApp accounts", async () => {
    const repo = new WhatsAppRepository();
    await repo.insertMessage({
      id: "msg-a",
      accountId: "acc-A",
      contactId: null,
      remoteJid: "94765655026@s.whatsapp.net",
      messageId: "shared-wa-id",
      direction: "outbound",
      messageType: "text",
      content: "From A",
      mediaUrl: null,
      status: "sent",
      timestamp: "2026-12-23T08:00:00.000Z",
    });
    await repo.insertMessage({
      id: "msg-b",
      accountId: "acc-B",
      contactId: null,
      remoteJid: "94765655026@s.whatsapp.net",
      messageId: "shared-wa-id",
      direction: "outbound",
      messageType: "text",
      content: "From B",
      mediaUrl: null,
      status: "sent",
      timestamp: "2026-12-23T08:00:00.000Z",
    });

    const unknown = await repo.updateMessageStatus("acc-A", "does-not-exist", "read");
    expect(unknown).toBeNull();

    await repo.updateMessageStatus("acc-A", "shared-wa-id", "read");
    const msgsA = await repo.listMessages("acc-A");
    const msgsB = await repo.listMessages("acc-B");
    expect(msgsA[0]?.status).toBe("read");
    expect(msgsB[0]?.status).toBe("sent");
  });

  it("allows transitioning pending message to failed", async () => {
    const repo = new WhatsAppRepository();
    await repo.insertMessage({
      id: "msg-fail",
      accountId: "acc-1",
      contactId: null,
      remoteJid: "94765655026@s.whatsapp.net",
      messageId: "wa-msg-fail",
      direction: "outbound",
      messageType: "text",
      content: "Offline send",
      mediaUrl: null,
      status: "pending",
      timestamp: "2026-12-23T08:00:00.000Z",
    });

    const failed = await repo.updateMessageStatus("acc-1", "wa-msg-fail", "failed");
    expect(failed?.status).toBe("failed");
  });
});
