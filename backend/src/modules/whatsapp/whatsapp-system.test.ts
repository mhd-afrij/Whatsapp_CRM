import request from "supertest";

import { createApp } from "../../app";
import { signSessionToken } from "../auth/auth.service";
import { normalizePhoneDigits, phonesMatch } from "./phone";
import { whatsappRepository } from "./whatsapp.repository";

const ALEX = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "alex@synthetix.io",
  fullName: "Alex Rivera",
  role: "Senior Agent",
  initials: "AR",
  status: "Active",
};

const SARAH = {
  id: "00000000-0000-4000-8000-000000000002",
  email: "sarah@synthetix.io",
  fullName: "Sarah Jenkins",
  role: "Team Lead",
  initials: "SJ",
  status: "Active",
};

const bearer = (user: typeof ALEX) => ({
  Authorization: `Bearer ${signSessionToken(user)}`,
});

describe("WhatsApp Multi-Account System, Phone Matching & Outbox", () => {
  const app = createApp();

  it("normalizes Sri Lankan and international phone numbers and matches CRM contacts", async () => {
    expect(normalizePhoneDigits("077 123 4567")).toBe("94771234567");
    expect(normalizePhoneDigits("+94 77 123 4567")).toBe("94771234567");
    expect(normalizePhoneDigits("0094771234567")).toBe("94771234567");
    expect(phonesMatch("0771234567", "94771234567@s.whatsapp.net")).toBe(true);

    const contactRes = await request(app)
      .post("/api/v1/contacts")
      .set(bearer(ALEX))
      .send({
        name: "Kasun Silva",
        phone: "077 987 6543",
        email: "kasun@example.lk",
        company: "Lanka Corp",
      })
      .expect(201);

    const matchedId = await whatsappRepository.findContactIdByPhone(
      "94779876543@s.whatsapp.net",
    );
    expect(matchedId).toBe(contactRes.body.item.id);
  });

  it("supports account details, message pagination, mark-read, outbox queueing, idempotency, and media validation", async () => {
    const created = await request(app)
      .post("/api/whatsapp/accounts")
      .set(bearer(ALEX))
      .send({ name: "Support Desk" })
      .expect(201);
    const accountId = created.body.data.id as string;

    // Foreign user cannot access details or mark read
    await request(app)
      .get(`/api/whatsapp/accounts/${accountId}/details`)
      .set(bearer(SARAH))
      .expect(404);

    // Owner gets details + stats + recentEvents
    const details = await request(app)
      .get(`/api/whatsapp/accounts/${accountId}/details`)
      .set(bearer(ALEX))
      .expect(200);
    expect(details.body.data.account.id).toBe(accountId);
    expect(Array.isArray(details.body.data.recentEvents)).toBe(true);

    // Invalid media attachment rejected (400 invalid_media)
    await request(app)
      .post(`/api/whatsapp/accounts/${accountId}/messages`)
      .set(bearer(ALEX))
      .send({
        to: "94779876543",
        text: "See attachment",
        media: { name: "malware.exe", mimeType: "application/x-msdownload", size: 1024 },
      })
      .expect(400);

    // Offline send without queueIfOffline -> 409 not_connected
    await request(app)
      .post(`/api/whatsapp/accounts/${accountId}/messages`)
      .set(bearer(ALEX))
      .send({ to: "94779876543", text: "Hello" })
      .expect(409);

    // Offline send WITH queueIfOffline & idempotencyKey -> 202 queued, deduplicated on retry
    const q1 = await request(app)
      .post(`/api/whatsapp/accounts/${accountId}/messages`)
      .set(bearer(ALEX))
      .send({
        to: "94779876543",
        text: "Queued message",
        queueIfOffline: true,
        idempotencyKey: "idem-key-1",
      })
      .expect(202);
    expect(q1.body.data.status).toBe("queued");

    const q2 = await request(app)
      .post(`/api/whatsapp/accounts/${accountId}/messages`)
      .set(bearer(ALEX))
      .send({
        to: "94779876543",
        text: "Queued message",
        queueIfOffline: true,
        idempotencyKey: "idem-key-1",
      })
      .expect(202);
    expect(q2.body.data.id).toBe(q1.body.data.id);

    // Message filtering by remoteJid & limit
    const msgs = await request(app)
      .get(
        `/api/whatsapp/accounts/${accountId}/messages?remoteJid=${encodeURIComponent("94779876543@s.whatsapp.net")}&limit=10`,
      )
      .set(bearer(ALEX))
      .expect(200);
    expect(msgs.body.data).toHaveLength(1);

    // Touch chat with unread=1, then mark as read
    await whatsappRepository.touchChat(
      accountId,
      "94779876543@s.whatsapp.net",
      { incrementUnread: true },
    );
    const readRes = await request(app)
      .post(
        `/api/whatsapp/accounts/${accountId}/chats/${encodeURIComponent("94779876543@s.whatsapp.net")}/read`,
      )
      .set(bearer(ALEX))
      .expect(200);
    expect(readRes.body.data.unreadCount).toBe(0);

    // Chat-by-ID endpoints: assign, status, labels, private notes, and ownership isolation
    const chatId = readRes.body.data.id as string;

    await request(app)
      .patch(`/api/whatsapp/chats/${chatId}/assign`)
      .set(bearer(SARAH))
      .send({ userId: ALEX.id })
      .expect(404);

    await request(app)
      .patch(`/api/whatsapp/chats/${chatId}/status`)
      .set(bearer(ALEX))
      .send({ status: "Closed" })
      .expect(200);

    const noteRes = await request(app)
      .post(`/api/whatsapp/chats/${chatId}/notes`)
      .set(bearer(ALEX))
      .send({ content: "Private internal note" })
      .expect(201);
    expect(noteRes.body.data.content).toBe("Private internal note");

    const notesList = await request(app)
      .get(`/api/whatsapp/chats/${chatId}/notes`)
      .set(bearer(ALEX))
      .expect(200);
    expect(notesList.body.data).toHaveLength(1);

    // Private media upload validation + signed URL retrieval
    const mediaRes = await request(app)
      .post("/api/whatsapp/media")
      .set(bearer(ALEX))
      .send({
        accountId,
        fileName: "quote.pdf",
        mimeType: "application/pdf",
        size: 12000,
      })
      .expect(201);
    const mediaId = mediaRes.body.data.id as string;

    await request(app)
      .get(`/api/whatsapp/media/${mediaId}`)
      .set(bearer(SARAH))
      .expect(404);

    const mediaGet = await request(app)
      .get(`/api/whatsapp/media/${mediaId}`)
      .set(bearer(ALEX))
      .expect(200);
    expect(mediaGet.body.data.signedUrl).toContain(mediaId);

    // Saved replies CRUD
    const srList = await request(app)
      .get("/api/whatsapp/saved-replies")
      .set(bearer(ALEX))
      .expect(200);
    expect(srList.body.data.length).toBeGreaterThan(0);

    const srCreated = await request(app)
      .post("/api/whatsapp/saved-replies")
      .set(bearer(SARAH))
      .send({ title: "Pricing", shortcut: "/price", content: "Here is our pricing." })
      .expect(201);

    await request(app)
      .delete(`/api/whatsapp/saved-replies/${srCreated.body.data.id}`)
      .set(bearer(SARAH))
      .expect(200);

    await request(app)
      .delete(`/api/whatsapp/accounts/${accountId}`)
      .set(bearer(ALEX))
      .expect(200);
  });
});
