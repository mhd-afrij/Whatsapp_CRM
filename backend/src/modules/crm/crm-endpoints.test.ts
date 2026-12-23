import request from "supertest";

import { createApp } from "../../app";
import { signSessionToken } from "../auth/auth.service";

const AGENT = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "alex@synthetix.io",
  fullName: "Alex Rivera",
  role: "Senior Agent",
  initials: "AR",
  status: "Active",
};

const LEAD = {
  id: "00000000-0000-4000-8000-000000000002",
  email: "sarah@synthetix.io",
  fullName: "Sarah Jenkins",
  role: "Team Lead",
  initials: "SJ",
  status: "Active",
};

const OWNER = {
  id: "00000000-0000-4000-8000-000000000099",
  email: "owner@synthetix.io",
  fullName: "System Owner",
  role: "Owner",
  initials: "SO",
  status: "Active",
};

const bearer = (user: typeof AGENT) => ({
  Authorization: `Bearer ${signSessionToken(user)}`,
});

describe("Missing CRM, Settings, Audit, Analytics & Inbox APIs", () => {
  const app = createApp();

  it("enforces authentication (401) across all newly mounted endpoints", async () => {
    await request(app).get("/api/v1/overview").expect(401);
    await request(app).get("/api/v1/contacts").expect(401);
    await request(app).get("/api/v1/tasks").expect(401);
    await request(app).get("/api/v1/tags").expect(401);
    await request(app).get("/api/v1/segments").expect(401);
    await request(app).get("/api/v1/audit-logs").expect(401);
    await request(app).get("/api/v1/analytics").expect(401);
    await request(app).get("/api/v1/settings").expect(401);
    await request(app)
      .post("/api/v1/conversations/wa:123@s.whatsapp.net/messages")
      .send({ kind: "note", text: "test" })
      .expect(401);
    await request(app)
      .patch("/api/v1/conversations/wa:123@s.whatsapp.net/claim")
      .expect(401);
  });

  it("serves GET /api/v1/overview and GET /api/v1/analytics", async () => {
    const overview = await request(app)
      .get("/api/v1/overview")
      .set(bearer(AGENT))
      .expect(200);
    expect(typeof overview.body.activeConversations).toBe("number");
    expect(typeof overview.body.newLeads).toBe("number");
    expect(typeof overview.body.pendingFollowUps).toBe("number");
    expect(Array.isArray(overview.body.recentActivities)).toBe(true);

    const analytics = await request(app)
      .get("/api/v1/analytics?range=7d")
      .set(bearer(AGENT))
      .expect(200);
    expect(analytics.body.range).toBe("7d");
    expect(typeof analytics.body.totalConversations).toBe("number");
  });

  it("supports Contacts CRUD with search, pagination, and 404 handling", async () => {
    const created = await request(app)
      .post("/api/v1/contacts")
      .set(bearer(AGENT))
      .send({
        name: "Nimali Perera",
        phone: "+94771234567",
        email: "nimali@example.lk",
        company: "Colombo Tech",
      })
      .expect(201);
    const id = created.body.item.id as string;

    const list = await request(app)
      .get("/api/v1/contacts?q=Nimali&limit=10&offset=0")
      .set(bearer(AGENT))
      .expect(200);
    expect(list.body.items.some((c: { id: string }) => c.id === id)).toBe(true);

    const updated = await request(app)
      .patch(`/api/v1/contacts/${id}`)
      .set(bearer(AGENT))
      .send({ name: "Nimali Perera Updated", company: "Lanka Corp" })
      .expect(200);
    expect(updated.body.item.name).toBe("Nimali Perera Updated");
    expect(updated.body.item.company).toBe("Lanka Corp");

    await request(app)
      .delete(`/api/v1/contacts/${id}`)
      .set(bearer(AGENT))
      .expect(200);

    await request(app)
      .delete(`/api/v1/contacts/${id}`)
      .set(bearer(AGENT))
      .expect(404);
  });

  it("supports Tasks CRUD (GET, POST, PATCH)", async () => {
    const created = await request(app)
      .post("/api/v1/tasks")
      .set(bearer(AGENT))
      .send({
        title: "Follow up WhatsApp quote",
        customer: "Nimali Perera",
        priority: "High",
      })
      .expect(201);
    const id = created.body.item.id as string;

    const updated = await request(app)
      .patch(`/api/v1/tasks/${id}`)
      .set(bearer(AGENT))
      .send({ completed: true })
      .expect(200);
    expect(updated.body.item.completed).toBe(true);

    const list = await request(app)
      .get("/api/v1/tasks?completed=true")
      .set(bearer(AGENT))
      .expect(200);
    expect(list.body.items.some((t: { id: string }) => t.id === id)).toBe(true);
  });

  it("supports Tags & Segments with RBAC and duplicate prevention", async () => {
    // Agent lacks collab.tags.manage -> 403
    await request(app)
      .post("/api/v1/tags")
      .set(bearer(AGENT))
      .send({ name: "SriLankaVIP", color: "#16A34A" })
      .expect(403);

    const created = await request(app)
      .post("/api/v1/tags")
      .set(bearer(LEAD))
      .send({ name: "SriLankaVIP", color: "#16A34A" })
      .expect(201);

    // Duplicate tag name -> 409
    await request(app)
      .post("/api/v1/tags")
      .set(bearer(LEAD))
      .send({ name: "srilankavip", color: "#16A34A" })
      .expect(409);

    await request(app)
      .delete(`/api/v1/tags/${created.body.item.id}`)
      .set(bearer(LEAD))
      .expect(200);

    const segs = await request(app)
      .get("/api/v1/segments")
      .set(bearer(AGENT))
      .expect(200);
    expect(Array.isArray(segs.body.items)).toBe(true);
  });

  it("enforces audit.view RBAC on GET /api/v1/audit-logs and blocks mutations", async () => {
    await request(app).get("/api/v1/audit-logs").set(bearer(AGENT)).expect(403);

    const res = await request(app)
      .get("/api/v1/audit-logs")
      .set(bearer(LEAD))
      .expect(200);
    expect(Array.isArray(res.body.items)).toBe(true);

    await request(app)
      .delete("/api/v1/audit-logs/some-id")
      .set(bearer(OWNER))
      .expect(404);
  });

  it("enforces settings.view / settings.manage RBAC and validates PATCH/PUT /api/v1/settings", async () => {
    await request(app)
      .get("/api/v1/settings")
      .set(bearer(AGENT))
      .expect(200);

    await request(app)
      .patch("/api/v1/settings")
      .set(bearer(AGENT))
      .send({ workspaceName: "Hacked" })
      .expect(403);

    await request(app)
      .patch("/api/v1/settings")
      .set(bearer(OWNER))
      .send({ webhookUrl: "not-a-url" })
      .expect(400);

    const updated = await request(app)
      .patch("/api/v1/settings")
      .set(bearer(OWNER))
      .send({ workspaceName: "Royal CRM" })
      .expect(200);
    expect(updated.body.workspaceName).toBe("Royal CRM");
  });

  it("handles Inbox messages (private notes, WhatsApp offline 409) and conversation claim", async () => {
    // Private note on wa: thread succeeds without sending to WhatsApp
    const noteRes = await request(app)
      .post("/api/v1/conversations/wa:94771234567@s.whatsapp.net/messages")
      .set(bearer(AGENT))
      .send({ kind: "note", text: "Internal follow-up note" })
      .expect(201);
    expect(noteRes.body.item.kind).toBe("note");

    // Outgoing message on wa: thread without connected WhatsApp returns 409
    await request(app)
      .post("/api/v1/conversations/wa:94771234567@s.whatsapp.net/messages")
      .set(bearer(AGENT))
      .send({ kind: "outgoing", text: "Hello from CRM" })
      .expect(409);

    // Claim wa: conversation via PATCH
    const claimRes = await request(app)
      .patch("/api/v1/conversations/wa:94771234567@s.whatsapp.net/claim")
      .set(bearer(AGENT))
      .send({ agentName: "Alex Rivera" })
      .expect(200);
    expect(claimRes.body.item.assignedTo).toBe("Alex Rivera");
  });

  it("returns proper QR status for owned vs nonexistent vs foreign WhatsApp accounts", async () => {
    const created = await request(app)
      .post("/api/whatsapp/accounts")
      .set(bearer(AGENT))
      .send({ name: "QR Check Line" })
      .expect(201);
    const accountId = created.body.data.id as string;

    // Owned account -> 200
    await request(app)
      .get(`/api/whatsapp/accounts/${accountId}/qr`)
      .set(bearer(AGENT))
      .expect(200);

    // Foreign user -> 404
    await request(app)
      .get(`/api/whatsapp/accounts/${accountId}/qr`)
      .set(bearer(LEAD))
      .expect(404);

    // Nonexistent account -> 404
    await request(app)
      .get("/api/whatsapp/accounts/00000000-0000-4000-8000-999999999999/qr")
      .set(bearer(AGENT))
      .expect(404);

    await request(app)
      .delete(`/api/whatsapp/accounts/${accountId}`)
      .set(bearer(AGENT))
      .expect(200);
  });
});
