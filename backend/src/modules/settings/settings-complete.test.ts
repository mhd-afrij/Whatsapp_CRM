import { createHmac } from "node:crypto";
import request from "supertest";

import { createApp } from "../../app";
import { repositories } from "../../data";
import { resetRateLimits } from "../../middleware/rate-limit";
import { signSessionToken } from "../auth/auth.service";
import { hashPassword } from "../auth/password";
import { computeRoleDiff } from "../roles/roles.service";
import { DEFAULT_ORGANIZATION_ID } from "./settings.service";
import { settingsExtraService } from "./settings-extra.service";

const OWNER = {
  id: "00000000-0000-4000-8000-000000000099",
  email: "owner@synthetix.io",
  fullName: "System Owner",
  role: "Owner",
  initials: "SO",
  status: "Active",
};

const AGENT = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "alex@synthetix.io",
  fullName: "Alex Rivera",
  role: "Agent",
  initials: "AR",
  status: "Active",
};

const bearer = (user: typeof OWNER) => ({
  Authorization: `Bearer ${signSessionToken(user)}`,
});

describe("Complete Settings System — Security, RBAC & API Suite", () => {
  const app = createApp();

  beforeEach(() => {
    repositories.reset();
    resetRateLimits();
  });

  describe("Role diff & permission unit checks", () => {
    it("computes added and removed permissions accurately", () => {
      const diff = computeRoleDiff(
        ["inbox.view_assigned", "crm.contact.view"],
        ["inbox.view_assigned", "inbox.view_all", "billing.view"],
      );
      expect(diff.added).toEqual(["inbox.view_all", "billing.view"]);
      expect(diff.removed).toEqual(["crm.contact.view"]);
    });
  });

  describe("Authentication & RBAC enforcement across all settings endpoints", () => {
    it("rejects unauthenticated requests with 401 and insufficient permissions with 403", async () => {
      const endpoints: Array<{
        method: "get" | "post" | "patch" | "put";
        path: string;
        body?: object;
        agentForbidden?: boolean;
      }> = [
        { method: "get", path: "/api/v1/settings", agentForbidden: false },
        { method: "patch", path: "/api/v1/settings", body: { workspaceName: "X" }, agentForbidden: true },
        { method: "get", path: "/api/v1/settings/whatsapp", agentForbidden: false },
        { method: "patch", path: "/api/v1/settings/whatsapp", body: { phoneNumberId: "123" }, agentForbidden: true },
        { method: "post", path: "/api/v1/settings/whatsapp/rotate-verify-token", agentForbidden: true },
        { method: "get", path: "/api/v1/settings/templates", agentForbidden: false },
        { method: "get", path: "/api/v1/settings/pipelines", agentForbidden: false },
        { method: "post", path: "/api/v1/settings/pipelines", body: { name: "Support" }, agentForbidden: true },
        { method: "post", path: "/api/v1/custom-fields", body: { name: "Region" }, agentForbidden: true },
        { method: "get", path: "/api/v1/settings/automations", agentForbidden: false },
        { method: "patch", path: "/api/v1/settings/automations/auto-round-robin", body: { enabled: false }, agentForbidden: true },
        { method: "get", path: "/api/v1/settings/billing", agentForbidden: true },
        { method: "post", path: "/api/v1/settings/danger/delete-workspace", body: { workspaceName: "X", password: "p" }, agentForbidden: true },
      ];

      for (const ep of endpoints) {
        await request(app)[ep.method](ep.path).send(ep.body ?? {}).expect(401);
        if (ep.agentForbidden) {
          await request(app)[ep.method](ep.path).set(bearer(AGENT)).send(ep.body ?? {}).expect(403);
        }
      }
    });

    it("prevents a user from changing their own role and protects the last Owner", async () => {
      const ownerRole = await repositories.roles.findBySlug("owner");
      const agentRole = await repositories.roles.findBySlug("agent");
      expect(ownerRole).toBeTruthy();
      expect(agentRole).toBeTruthy();

      const ownerUser = await repositories.users.create({
        email: "sole-owner@synthetix.io",
        name: "Sole Owner",
        passwordHash: await hashPassword("Password123!"),
        roleId: ownerRole!.id,
        status: "active",
        now: new Date(),
      });

      const ownerToken = signSessionToken({
        id: ownerUser.id,
        email: ownerUser.email,
        fullName: ownerUser.name,
        role: "Owner",
        initials: "SO",
        status: "Active",
      });

      // Cannot change own role
      const selfChange = await request(app)
        .patch(`/api/v1/auth/users/${ownerUser.id}`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ roleId: agentRole!.id });
      expect(selfChange.status).toBe(403);

      // Admin cannot demote/suspend/delete last owner
      const adminUser = await repositories.users.create({
        email: "admin-peer@synthetix.io",
        name: "Admin Peer",
        passwordHash: await hashPassword("Password123!"),
        roleId: (await repositories.roles.findBySlug("administrator"))!.id,
        status: "active",
        now: new Date(),
      });
      const adminToken = signSessionToken({
        id: adminUser.id,
        email: adminUser.email,
        fullName: adminUser.name,
        role: "Administrator",
        initials: "AP",
        status: "Active",
      });

      await request(app)
        .patch(`/api/v1/auth/users/${ownerUser.id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ roleId: agentRole!.id })
        .expect(409);

      await request(app)
        .post(`/api/v1/auth/users/${ownerUser.id}/suspend`)
        .set("Authorization", `Bearer ${adminToken}`)
        .expect(409);

      await request(app)
        .delete(`/api/v1/auth/users/${ownerUser.id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .expect(409);
    });

    it("reflects role changes immediately on the affected user's next request", async () => {
      const agentRole = (await repositories.roles.findBySlug("agent"))!;
      const adminRole = (await repositories.roles.findBySlug("administrator"))!;

      const targetUser = await repositories.users.create({
        email: "promoted@synthetix.io",
        name: "Promoted User",
        passwordHash: await hashPassword("Password123!"),
        roleId: agentRole.id,
        status: "active",
        now: new Date(),
      });

      // Sign in as targetUser -> gets 403 on billing/settings.manage
      const loginRes = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "promoted@synthetix.io", password: "Password123!" })
        .expect(200);
      const userToken = loginRes.body.accessToken as string;

      await request(app)
        .get("/api/v1/settings/billing")
        .set("Authorization", `Bearer ${userToken}`)
        .expect(403);

      // Owner promotes user to Administrator
      await request(app)
        .patch(`/api/v1/auth/users/${targetUser.id}`)
        .set(bearer(OWNER))
        .send({ roleId: adminRole.id })
        .expect(200);

      // Next request with same token resolves current DB role permissions -> 200!
      await request(app)
        .get("/api/v1/settings/billing")
        .set("Authorization", `Bearer ${userToken}`)
        .expect(200);
    });
  });

  describe("WhatsApp token rotation, masking, E.164 validation & webhook HMAC verification", () => {
    it("masks tokens, invalidates old access token on rotation, and logs audit entry", async () => {
      const initialRes = await request(app)
        .patch("/api/v1/settings/whatsapp")
        .set(bearer(OWNER))
        .send({
          phoneNumberId: "1234567890",
          accessToken: "EAAB_OLD_TOKEN_SECRET_1111",
          appSecret: "my_super_secret_app_key",
        })
        .expect(200);

      expect(initialRes.body.data.accessTokenMasked).toBe("••••••••••••1111");
      expect(JSON.stringify(initialRes.body)).not.toContain("EAAB_OLD_TOKEN_SECRET_1111");
      expect(
        settingsExtraService.getActiveDecryptedAccessToken(DEFAULT_ORGANIZATION_ID),
      ).toBe("EAAB_OLD_TOKEN_SECRET_1111");

      const rotatedRes = await request(app)
        .post("/api/v1/settings/whatsapp/rotate-access-token")
        .set(bearer(OWNER))
        .send({ accessToken: "EAAB_NEW_TOKEN_SECRET_9999" })
        .expect(200);

      expect(rotatedRes.body.data.accessTokenMasked).toBe("••••••••••••9999");
      expect(
        settingsExtraService.getActiveDecryptedAccessToken(DEFAULT_ORGANIZATION_ID),
      ).toBe("EAAB_NEW_TOKEN_SECRET_9999");

      const auditRes = await request(app)
        .get("/api/v1/audit-logs?action=Token")
        .set(bearer(OWNER))
        .expect(200);
      expect(auditRes.body.items.length).toBeGreaterThan(0);
    });

    it("rejects invalid webhook signatures with 401 and accepts valid HMAC-SHA256 signatures", async () => {
      await request(app)
        .patch("/api/v1/settings/whatsapp")
        .set(bearer(OWNER))
        .send({ appSecret: "webhook_secret_key_123" })
        .expect(200);

      const payload = JSON.stringify({ object: "whatsapp_business_account", entry: [] });
      await request(app)
        .post("/api/v1/webhooks/whatsapp")
        .set("Content-Type", "application/json")
        .set("X-Hub-Signature-256", "sha256=deadbeef")
        .send(payload)
        .expect(401);

      const validSig = `sha256=${createHmac("sha256", "webhook_secret_key_123").update(payload).digest("hex")}`;
      await request(app)
        .post("/api/v1/webhooks/whatsapp")
        .set("Content-Type", "application/json")
        .set("X-Hub-Signature-256", validSig)
        .send(payload)
        .expect(200);
    });

    it("validates phone numbers for test-message and returns field errors", async () => {
      const res = await request(app)
        .post("/api/v1/settings/whatsapp/test-message")
        .set(bearer(OWNER))
        .send({ phone: "12", message: "Hello" })
        .expect(400);
      expect(res.body.code).toBe("validation_error");
      expect(res.body.field).toBe("phone");
    });
  });

  describe("Pipelines, Custom Fields, Tags, Automations & Audit immutability", () => {
    it("requires moveToStageId when deleting a stage that has leads and archives custom fields", async () => {
      const pipelinesRes = await request(app)
        .get("/api/v1/settings/pipelines")
        .set(bearer(OWNER))
        .expect(200);
      const defaultPipeline = pipelinesRes.body.data[0];
      const newStage = defaultPipeline.stages.find((s: { name: string }) => s.name === "New");
      const contactedStage = defaultPipeline.stages.find((s: { name: string }) => s.name === "Contacted");

      if (newStage && newStage.leadCount > 0 && contactedStage) {
        await request(app)
          .delete(`/api/v1/settings/pipelines/${defaultPipeline.id}/stages/${newStage.id}`)
          .set(bearer(OWNER))
          .expect(409);

        const movedRes = await request(app)
          .delete(
            `/api/v1/settings/pipelines/${defaultPipeline.id}/stages/${newStage.id}?moveToStageId=${contactedStage.id}`,
          )
          .set(bearer(OWNER))
          .expect(200);
        expect(movedRes.body.deleted).toBe(true);
      }

      const cfRes = await request(app)
        .post("/api/v1/custom-fields")
        .set(bearer(OWNER))
        .send({ name: "VIP Tier", type: "single_select", options: ["Gold", "Silver"] })
        .expect(201);
      const fieldId = cfRes.body.data.id as string;

      const delRes = await request(app)
        .delete(`/api/v1/custom-fields/${fieldId}`)
        .set(bearer(OWNER))
        .expect(200);
      expect(delRes.body.archived).toBe(true);
      expect(delRes.body.data.archived).toBe(true);
    });

    it("enforces rate limiting on test-message when enabled", async () => {
      for (let i = 0; i < 5; i += 1) {
        await request(app)
          .post("/api/v1/settings/whatsapp/test-message")
          .set(bearer(OWNER))
          .set("x-test-ratelimit", "1")
          .send({ phone: "12", message: "Hi" });
      }
      await request(app)
        .post("/api/v1/settings/whatsapp/test-message")
        .set(bearer(OWNER))
        .set("x-test-ratelimit", "1")
        .send({ phone: "12", message: "Hi" })
        .expect(429);
    });

    it("blocks audit log mutations", async () => {
      await request(app).patch("/api/v1/audit-logs/1").set(bearer(OWNER)).expect(404);
      await request(app).delete("/api/v1/audit-logs/1").set(bearer(OWNER)).expect(404);
    });

    it("supports creating and deleting templates and automations with RBAC", async () => {
      await request(app)
        .post("/api/v1/settings/templates")
        .set(bearer(AGENT))
        .send({ name: "agent_tpl", body: "Hello" })
        .expect(403);

      const tplRes = await request(app)
        .post("/api/v1/settings/templates")
        .set(bearer(OWNER))
        .send({ name: "booking_confirm", category: "UTILITY", body: "Confirmed {{1}}" })
        .expect(201);
      expect(tplRes.body.data.name).toBe("booking_confirm");

      await request(app)
        .delete(`/api/v1/settings/templates/${tplRes.body.data.id}`)
        .set(bearer(OWNER))
        .expect(200);

      const autoRes = await request(app)
        .post("/api/v1/settings/automations")
        .set(bearer(OWNER))
        .send({
          name: "Welcome Flow",
          trigger: "Message Received",
          actions: ["Send Welcome Message"],
        })
        .expect(201);
      expect(autoRes.body.data.name).toBe("Welcome Flow");

      await request(app)
        .delete(`/api/v1/settings/automations/${autoRes.body.data.id}`)
        .set(bearer(OWNER))
        .expect(200);
    });

    it("persists organization profile, regional prefs, holidays, after-hours config, logo upload & validates business hour overlaps", async () => {
      // Reject overlapping intervals
      const badHours = await request(app)
        .patch("/api/v1/settings")
        .set(bearer(OWNER))
        .send({
          businessHours: {
            monday: {
              open: "09:00",
              close: "17:00",
              closed: false,
              intervals: [
                { start: "09:00", end: "13:00" },
                { start: "12:00", end: "17:00" },
              ],
            },
            tuesday: { open: "09:00", close: "18:00", closed: false },
            wednesday: { open: "09:00", close: "18:00", closed: false },
            thursday: { open: "09:00", close: "18:00", closed: false },
            friday: { open: "09:00", close: "18:00", closed: false },
            saturday: { open: "10:00", close: "14:00", closed: true },
            sunday: { open: "10:00", close: "14:00", closed: true },
          },
        })
        .expect(400);
      expect(badHours.body.code).toBe("validation_error");

      // Valid update normalizes E.164 phone and saves holidays + afterHoursConfig
      const saved = await request(app)
        .patch("/api/v1/settings")
        .set(bearer(OWNER))
        .send({
          description: "24/7 WhatsApp support hub",
          website: "https://synthetix.io",
          contactEmail: "desk@synthetix.io",
          contactPhone: "0771234567",
          timeFormat: "24h",
          weekStartDay: "sunday",
          numberFormat: "1 234.56",
          holidays: [
            { id: "h1", date: "2026-12-25", name: "Christmas Day", closed: true },
          ],
          afterHoursConfig: {
            autoOutOfOfficeEnabled: true,
            outOfOfficeMessage: "We are closed for the day.",
            welcomeMessageEnabled: true,
            welcomeMessage: "Hi there!",
            pauseSlaOutsideHours: true,
            markAgentsUnavailableAfterHours: true,
          },
        })
        .expect(200);

      expect(saved.body.contactPhone).toBe("+94771234567");
      expect(saved.body.timeFormat).toBe("24h");
      expect(saved.body.holidays).toHaveLength(1);
      expect(saved.body.afterHoursConfig.outOfOfficeMessage).toBe(
        "We are closed for the day.",
      );

      // Logo upload & delete RBAC
      await request(app)
        .post("/api/v1/settings/workspace/logo")
        .set(bearer(AGENT))
        .send({ dataUrl: "data:image/png;base64,iVBORw0KGgo=" })
        .expect(403);

      const logoUp = await request(app)
        .post("/api/v1/settings/workspace/logo")
        .set(bearer(OWNER))
        .send({ dataUrl: "data:image/png;base64,iVBORw0KGgo=" })
        .expect(200);
      expect(logoUp.body.logoUrl).toContain("data:image/png;base64,");

      const logoDel = await request(app)
        .delete("/api/v1/settings/workspace/logo")
        .set(bearer(OWNER))
        .expect(200);
      expect(logoDel.body.logoUrl).toBe("");
    });
  });
});
