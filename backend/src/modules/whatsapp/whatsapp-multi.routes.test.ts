import request from "supertest";

import { createApp } from "../../app";
import { repositories } from "../../data";
import { signSessionToken } from "../auth/auth.service";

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

describe("whatsapp routes", () => {
  const app = createApp();

  it("rejects unauthenticated requests", async () => {
    await request(app).get("/api/whatsapp/accounts").expect(401);
    await request(app).get("/api/whatsapp/health").expect(401);
  });

  it("no longer exposes the unauthenticated legacy router", async () => {
    const response = await request(app).get("/whatsapp/qr").expect(404);
    expect(response.body).toEqual({ error: "Not found" });
  });

  it("creates, lists, isolates and deletes accounts per owner", async () => {
    const created = await request(app)
      .post("/api/whatsapp/accounts")
      .set(bearer(ALEX))
      .send({ name: "Sales Line", isDefault: true })
      .expect(201);

    const accountId = created.body.data.id as string;
    expect(created.body.data.userId).toBe(ALEX.id);

    const list = await request(app)
      .get("/api/whatsapp/accounts")
      .set(bearer(ALEX))
      .expect(200);
    expect(list.body.data.map((row: { id: string }) => row.id)).toContain(
      accountId,
    );

    // Another authenticated user must not see or touch the account.
    const foreignList = await request(app)
      .get("/api/whatsapp/accounts")
      .set(bearer(SARAH))
      .expect(200);
    expect(
      foreignList.body.data.map((row: { id: string }) => row.id),
    ).not.toContain(accountId);

    await request(app)
      .get(`/api/whatsapp/accounts/${accountId}`)
      .set(bearer(SARAH))
      .expect(404);
    await request(app)
      .delete(`/api/whatsapp/accounts/${accountId}`)
      .set(bearer(SARAH))
      .expect(404);

    await request(app)
      .delete(`/api/whatsapp/accounts/${accountId}`)
      .set(bearer(ALEX))
      .expect(200);
  });

  it("validates account creation and message payloads", async () => {
    await request(app)
      .post("/api/whatsapp/accounts")
      .set(bearer(ALEX))
      .send({ name: "   " })
      .expect(400);

    const created = await request(app)
      .post("/api/whatsapp/accounts")
      .set(bearer(ALEX))
      .send({ name: "Throwaway" })
      .expect(201);
    const accountId = created.body.data.id as string;

    await request(app)
      .post(`/api/whatsapp/accounts/${accountId}/messages`)
      .set(bearer(ALEX))
      .send({})
      .expect(400);

    await request(app)
      .delete(`/api/whatsapp/accounts/${accountId}`)
      .set(bearer(ALEX))
      .expect(200);
  });

  it("returns manager health for the authenticated owner", async () => {
    const response = await request(app)
      .get("/api/whatsapp/health")
      .set(bearer(ALEX))
      .expect(200);

    expect(typeof response.body.data.accounts).toBe("number");
    expect(response.body.data.credentials).toBeUndefined();
  });

  it("shares an Owner's default WhatsApp account with all team members while blocking agent deletion", async () => {
    const ownerRole = await repositories.roles.findBySlug("owner");
    expect(ownerRole).not.toBeNull();
    const OWNER = {
      id: "00000000-0000-4000-8000-000000000099",
      email: "owner-shared-test@synthetix.io",
      fullName: "Workspace Owner",
      role: "Owner",
      initials: "WO",
      status: "Active",
    };
    const now = new Date();
    await repositories.users.create({
      id: OWNER.id,
      email: OWNER.email,
      name: OWNER.fullName,
      passwordHash: null,
      roleId: ownerRole!.id,
      status: "active",
      now,
    });

    const created = await request(app)
      .post("/api/whatsapp/accounts")
      .set(bearer(OWNER))
      .send({ name: "Company Main Line" })
      .expect(201);
    const sharedId = created.body.data.id as string;
    expect(created.body.data.isDefault).toBe(true);

    // Other team members (ALEX, SARAH) can list and use the Owner's default account
    const alexList = await request(app)
      .get("/api/whatsapp/accounts")
      .set(bearer(ALEX))
      .expect(200);
    expect(alexList.body.data.map((row: { id: string }) => row.id)).toContain(
      sharedId,
    );

    await request(app)
      .get(`/api/whatsapp/accounts/${sharedId}/chats`)
      .set(bearer(SARAH))
      .expect(200);

    // Non-admin team members cannot delete or disconnect the Owner's shared account
    await request(app)
      .delete(`/api/whatsapp/accounts/${sharedId}`)
      .set(bearer(ALEX))
      .expect(404);
    await request(app)
      .post(`/api/whatsapp/accounts/${sharedId}/disconnect`)
      .set(bearer(ALEX))
      .expect(404);

    // Owner can delete it
    await request(app)
      .delete(`/api/whatsapp/accounts/${sharedId}`)
      .set(bearer(OWNER))
      .expect(200);
  });
});
