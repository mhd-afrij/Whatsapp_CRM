import request from "supertest";

import { createApp } from "../../app";
import { resetRateLimits } from "../../middleware/rate-limit";
import { createRole, slugify } from "../roles/roles.service";
import { hashPassword, verifyPassword } from "./password";
import { PERMISSIONS } from "./permissions";

const ALEX_LOGIN = {
  email: "alex@synthetix.io",
  password: "password123",
};

describe("CodeQL Security Remediation Regression Suite", () => {
  const app = createApp();

  beforeEach(() => {
    resetRateLimits();
  });

  describe("Rate limiting (429 + Retry-After + independent keys)", () => {
    it("enforces loginRateLimiter with HTTP 429 and Retry-After header", async () => {
      for (let i = 0; i < 10; i++) {
        await request(app)
          .post("/api/v1/auth/login")
          .set("X-Forwarded-For", "203.0.113.10")
          .set("x-test-ratelimit", "1")
          .send({ email: "alex@synthetix.io", password: "wrong-password-1" })
          .expect(401);
      }

      const blocked = await request(app)
        .post("/api/v1/auth/login")
        .set("X-Forwarded-For", "203.0.113.10")
        .set("x-test-ratelimit", "1")
        .send({ email: "alex@synthetix.io", password: "wrong-password-1" })
        .expect(429);

      expect(blocked.headers["retry-after"]).toBeDefined();
      expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
      expect(blocked.body).toEqual({
        error: {
          code: "rate_limited",
          message: "Too many requests. Please wait before trying again.",
        },
      });
    });

    it("enforces strict passwordResetRateLimiter on /forgot-password", async () => {
      for (let i = 0; i < 5; i++) {
        await request(app)
          .post("/api/v1/auth/forgot-password")
          .set("x-test-ratelimit", "1")
          .send({ email: "alex@synthetix.io" })
          .expect(200);
      }

      const blocked = await request(app)
        .post("/api/v1/auth/forgot-password")
        .set("x-test-ratelimit", "1")
        .send({ email: "alex@synthetix.io" })
        .expect(429);

      expect(blocked.headers["retry-after"]).toBeDefined();
    });

    it("rate-limits /api/v1/webhooks/whatsapp", async () => {
      const res = await request(app)
        .post("/api/v1/webhooks/whatsapp")
        .set("x-test-ratelimit", "1")
        .send({ entry: [] });
      expect([200, 401]).toContain(res.status);
      expect(res.headers["ratelimit"] || res.headers["ratelimit-limit"]).toBeDefined();
    });
  });

  describe("CSRF protection (double-submit signed cookie + Origin check)", () => {
    it("rejects missing or tampered CSRF tokens and allows valid cookie or Bearer-only requests", async () => {
      const agent = request.agent(app);
      const loginRes = await agent
        .post("/api/v1/auth/login")
        .send(ALEX_LOGIN)
        .expect(200);

      const csrfToken = loginRes.body.csrfToken as string;
      expect(csrfToken).toBeTruthy();

      // Missing token -> 403
      await agent
        .post("/api/whatsapp/accounts")
        .set("Origin", "http://localhost:3000")
        .send({ name: "Missing CSRF" })
        .expect(403);

      // Invalid/tampered token -> 403
      await agent
        .post("/api/whatsapp/accounts")
        .set("Origin", "http://localhost:3000")
        .set("X-CSRF-Token", "tampered-token")
        .send({ name: "Tampered CSRF" })
        .expect(403);

      // Cross-origin -> 403
      await agent
        .post("/api/whatsapp/accounts")
        .set("Origin", "https://attacker.example")
        .set("X-CSRF-Token", csrfToken)
        .send({ name: "Cross Origin" })
        .expect(403);

      // Valid token + valid origin -> 201
      const created = await agent
        .post("/api/whatsapp/accounts")
        .set("Origin", "http://localhost:3000")
        .set("X-CSRF-Token", csrfToken)
        .send({ name: "CSRF Validated Line" })
        .expect(201);

      // Bearer-only request (no session cookie) -> allowed without CSRF token
      const bearerToken = loginRes.body.accessToken as string;
      await request(app)
        .delete(`/api/whatsapp/accounts/${created.body.data.id}`)
        .set("Authorization", `Bearer ${bearerToken}`)
        .expect(200);
    });
  });

  describe("Password hashing & sensitive data protection", () => {
    it("hashes passwords with Argon2id and never exposes password fields in login response", async () => {
      const digest = await hashPassword("correct-horse-battery-staple");
      expect(digest.startsWith("$argon2id$")).toBe(true);
      await expect(
        verifyPassword(digest, "correct-horse-battery-staple"),
      ).resolves.toBe(true);
      await expect(verifyPassword(digest, "wrong-password")).resolves.toBe(
        false,
      );

      const loginRes = await request(app)
        .post("/api/v1/auth/login")
        .send(ALEX_LOGIN)
        .expect(200);
      const serialized = JSON.stringify(loginRes.body);
      expect(serialized).not.toContain("password123");
      expect(serialized).not.toContain("passwordHash");
    });
  });

  describe("ReDoS & role name validation", () => {
    it("rejects oversized and malicious ReDoS payloads in linear time", async () => {
      const start = performance.now();
      expect(() => slugify("_".repeat(50_000))).toThrow(/Role name/);
      const elapsed = performance.now() - start;
      expect(elapsed).toBeLessThan(50);

      await expect(
        createRole([...PERMISSIONS], {
          name: "a".repeat(81),
          permissions: ["users.read"],
        }),
      ).rejects.toMatchObject({ status: 400, code: "invalid_role_name" });

      expect(slugify("  Support   Team Lead!! ")).toBe("support_team_lead");
    });
  });
});
