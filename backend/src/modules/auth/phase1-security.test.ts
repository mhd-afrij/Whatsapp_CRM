import request from "supertest";

import { createApp } from "../../app";
import {
  refresh,
  signSessionToken,
  validateAuthRuntimeConfig,
} from "./auth.service";
import { signAccessToken, verifyAccessToken } from "./tokens";

const ALEX_LOGIN = {
  email: "alex@synthetix.io",
  password: "password123",
};

const SARAH_LOGIN = {
  email: "sarah@synthetix.io",
  password: "password123",
};

describe("Phase 1 Security Remediation", () => {
  const app = createApp();

  describe("Production secret validation", () => {
    it("fails fast in production when JWT secrets are missing or short", () => {
      expect(() =>
        validateAuthRuntimeConfig({ nodeEnv: "production" }),
      ).toThrow(/JWT_ACCESS_SECRET/);

      expect(() =>
        validateAuthRuntimeConfig({
          nodeEnv: "production",
          jwtAccessSecret: "a".repeat(32),
        }),
      ).toThrow(/JWT_REFRESH_SECRET/);

      expect(() =>
        validateAuthRuntimeConfig({
          nodeEnv: "production",
          jwtAccessSecret: "a".repeat(32),
          jwtRefreshSecret: "b".repeat(32),
        }),
      ).not.toThrow();

      expect(() =>
        validateAuthRuntimeConfig({ nodeEnv: "development" }),
      ).not.toThrow();
    });
  });

  describe("JWT expiration and validation", () => {
    it("rejects expired and tampered JWT access tokens", async () => {
      const expired = await signAccessToken(
        {
          userId: "00000000-0000-4000-8000-000000000001",
          roleId: "role-1",
          familyId: "fam-1",
          permissions: ["users.read"],
        },
        new Date(Date.now() - 1000 * 60 * 60 * 24),
      );

      await expect(verifyAccessToken(expired)).rejects.toMatchObject({
        status: 401,
      });

      await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${expired}`)
        .expect(401);

      await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${expired}tampered`)
        .expect(401);
    });
  });

  describe("Refresh token rotation, reuse detection, concurrency & logout", () => {
    it("rotates refresh tokens and revokes the family on reuse", async () => {
      const loginRes = await request(app)
        .post("/api/v1/auth/login")
        .send(ALEX_LOGIN)
        .expect(200);

      const firstRefresh = loginRes.body.refreshToken as string;
      const firstAccess = loginRes.body.accessToken as string;
      expect(firstRefresh).toBeTruthy();
      expect(firstAccess).toBeTruthy();

      // Legitimate rotation
      const refreshRes = await request(app)
        .post("/api/v1/auth/refresh")
        .send({ refreshToken: firstRefresh })
        .expect(200);

      const secondRefresh = refreshRes.body.refreshToken as string;
      const secondAccess = refreshRes.body.accessToken as string;
      expect(secondRefresh).toBeTruthy();
      expect(secondRefresh).not.toBe(firstRefresh);

      // Reusing the old rotated token must fail and revoke the whole family
      await request(app)
        .post("/api/v1/auth/refresh")
        .send({ refreshToken: firstRefresh })
        .expect(401);

      // The previously issued secondRefresh & secondAccess are now revoked too
      await request(app)
        .post("/api/v1/auth/refresh")
        .send({ refreshToken: secondRefresh })
        .expect(401);

      await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${secondAccess}`)
        .expect(401);
    });

    it("handles concurrent refresh requests safely without issuing two active tokens", async () => {
      const loginRes = await request(app)
        .post("/api/v1/auth/login")
        .send(ALEX_LOGIN)
        .expect(200);

      const token = loginRes.body.refreshToken as string;
      const results = await Promise.allSettled([refresh(token), refresh(token)]);
      const fulfilled = results.filter((r) => r.status === "fulfilled");
      const rejected = results.filter((r) => r.status === "rejected");

      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
    });

    it("revokes the session family on logout", async () => {
      const loginRes = await request(app)
        .post("/api/v1/auth/login")
        .send(ALEX_LOGIN)
        .expect(200);

      const accessToken = loginRes.body.accessToken as string;
      const refreshToken = loginRes.body.refreshToken as string;

      await request(app)
        .post("/api/v1/auth/logout")
        .set("Authorization", `Bearer ${accessToken}`)
        .send({ refreshToken })
        .expect(200);

      await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${accessToken}`)
        .expect(401);

      await request(app)
        .post("/api/v1/auth/refresh")
        .send({ refreshToken })
        .expect(401);
    });
  });

  describe("CSRF protection & cross-origin blocking", () => {
    it("blocks cookie-authenticated mutations without CSRF token or from untrusted Origin", async () => {
      const agent = request.agent(app);
      const loginRes = await agent
        .post("/api/v1/auth/login")
        .send(ALEX_LOGIN)
        .expect(200);
      const csrfToken = loginRes.body.csrfToken as string;
      expect(csrfToken).toBeTruthy();

      // Missing X-CSRF-Token header -> 403
      await agent
        .post("/api/whatsapp/accounts")
        .send({ name: "No CSRF" })
        .expect(403);

      // Malicious cross-origin request even with CSRF header -> 403
      await agent
        .post("/api/whatsapp/accounts")
        .set("Origin", "https://evil.example")
        .set("X-CSRF-Token", csrfToken)
        .send({ name: "Evil Origin" })
        .expect(403);

      // Valid Origin + valid X-CSRF-Token -> 201
      const ok = await agent
        .post("/api/whatsapp/accounts")
        .set("Origin", "http://localhost:3000")
        .set("X-CSRF-Token", csrfToken)
        .send({ name: "Valid CSRF Line" })
        .expect(201);

      await agent
        .delete(`/api/whatsapp/accounts/${ok.body.data.id}`)
        .set("Origin", "http://localhost:3000")
        .set("X-CSRF-Token", csrfToken)
        .expect(200);
    });
  });

  describe("User-management RBAC on /api/v1/auth/users", () => {
    it("requires authentication (401) and users.read permission (403 for agent, 200 for team lead)", async () => {
      await request(app).get("/api/v1/auth/users").expect(401);

      const agentToken = signSessionToken({
        id: "00000000-0000-4000-8000-000000000001",
        email: "alex@synthetix.io",
        fullName: "Alex Rivera",
        role: "Senior Agent",
        initials: "AR",
        status: "Active",
      });
      await request(app)
        .get("/api/v1/auth/users")
        .set("Authorization", `Bearer ${agentToken}`)
        .expect(403);

      const leadLogin = await request(app)
        .post("/api/v1/auth/login")
        .send(SARAH_LOGIN)
        .expect(200);

      await request(app)
        .get("/api/v1/auth/users")
        .set("Authorization", `Bearer ${leadLogin.body.accessToken}`)
        .expect(200);
    });
  });
});
