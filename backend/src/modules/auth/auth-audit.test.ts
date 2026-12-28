import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import request from "supertest";
import { io as ioClient } from "socket.io-client";

import { createApp } from "../../app";
import { createSocketServer } from "../../realtime/socket";
import { signSessionToken } from "./auth.service";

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

describe("Authentication, RBAC & Session Audit", () => {
  const app = createApp();

  it("returns 401 for unauthenticated requests to protected CRM, WhatsApp, and /me routes", async () => {
    await request(app).get("/api/v1/auth/me").expect(401);
    await request(app).get("/api/v1/leads").expect(401);
    await request(app).get("/api/v1/customers").expect(401);
    await request(app).get("/api/whatsapp/accounts").expect(401);
  });

  it("returns 401 for invalid or tampered tokens", async () => {
    const valid = signSessionToken(ALEX);
    await request(app)
      .get("/api/whatsapp/accounts")
      .set("Authorization", `Bearer ${valid}tampered`)
      .expect(401);

    await request(app)
      .get("/api/v1/leads")
      .set("Authorization", "Bearer not-a-jwt")
      .expect(401);

    await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", "crm_session=invalid.cookie.value")
      .expect(401);
  });

  it("returns 403 when an authenticated user lacks required permission", async () => {
    // ALEX is Senior Agent (has crm.lead.edit, lacks crm.lead.manage)
    await request(app)
      .post("/api/v1/custom-fields")
      .set(bearer(ALEX))
      .send({ name: "Industry", type: "text" })
      .expect(403);

    await request(app)
      .patch("/api/v1/pipeline/stages/reorder")
      .set(bearer(ALEX))
      .send({ stageIds: ["New", "Won"] })
      .expect(403);
  });

  it("allows valid authenticated users to access permitted resources", async () => {
    const me = await request(app)
      .get("/api/v1/auth/me")
      .set(bearer(ALEX))
      .expect(200);
    expect(me.body.user.email).toBe(ALEX.email);

    await request(app)
      .get("/api/whatsapp/accounts")
      .set(bearer(ALEX))
      .expect(200);

    const leadsRes = await request(app)
      .get("/api/v1/leads")
      .set(bearer(ALEX))
      .expect(200);
    expect(Array.isArray(leadsRes.body.data)).toBe(true);

    // SARAH is Team Lead (has crm.lead.manage)
    const cfRes = await request(app)
      .post("/api/v1/custom-fields")
      .set(bearer(SARAH))
      .send({ name: "AuditTestField", type: "text" })
      .expect(201);
    expect(cfRes.body.data.name).toBe("AuditTestField");

    const cfList = await request(app)
      .get("/api/v1/custom-fields")
      .set(bearer(ALEX))
      .expect(200);
    expect(
      cfList.body.data.some((f: { name: string }) => f.name === "AuditTestField"),
    ).toBe(true);
  });

  it("isolates WhatsApp accounts per user", async () => {
    const created = await request(app)
      .post("/api/whatsapp/accounts")
      .set(bearer(ALEX))
      .send({ name: "Audit Line" })
      .expect(201);
    const accountId = created.body.data.id as string;

    await request(app)
      .get(`/api/whatsapp/accounts/${accountId}`)
      .set(bearer(SARAH))
      .expect(404);

    await request(app)
      .delete(`/api/whatsapp/accounts/${accountId}`)
      .set(bearer(ALEX))
      .expect(200);
  });

  it("rejects unauthenticated Socket.IO connections and accepts valid tokens", async () => {
    const httpServer = createServer(app);
    const ioServer = createSocketServer(httpServer);

    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const { port } = httpServer.address() as AddressInfo;
    const url = `http://127.0.0.1:${port}`;

    try {
      await new Promise<void>((resolve, reject) => {
        const unauth = ioClient(url, {
          transports: ["websocket"],
          reconnection: false,
        });
        unauth.on("connect", () => {
          unauth.disconnect();
          reject(new Error("Expected unauthenticated socket to be rejected"));
        });
        unauth.on("connect_error", (err) => {
          expect(err.message).toBe("unauthorized");
          unauth.disconnect();
          resolve();
        });
      });

      await new Promise<void>((resolve, reject) => {
        const authed = ioClient(url, {
          auth: { token: signSessionToken(ALEX) },
          transports: ["websocket"],
          reconnection: false,
        });
        authed.on("connect", () => {
          authed.disconnect();
          resolve();
        });
        authed.on("connect_error", (err) => {
          authed.disconnect();
          reject(err);
        });
      });
    } finally {
      await new Promise<void>((resolve) => ioServer.close(() => resolve()));
    }
  });
});
