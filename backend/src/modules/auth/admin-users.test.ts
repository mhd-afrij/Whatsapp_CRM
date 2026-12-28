import request from "supertest";

import { createApp } from "../../app";
import { repositories } from "../../data";
import { signSessionToken } from "./auth.service";

const OWNER_TOKEN = signSessionToken({
  id: "00000000-0000-4000-8000-000000000099",
  email: "owner@synthetix.io",
  fullName: "System Owner",
  role: "Owner",
  initials: "SO",
  status: "Active",
});

const AGENT_TOKEN = signSessionToken({
  id: "00000000-0000-4000-8000-000000000001",
  email: "alex@synthetix.io",
  fullName: "Alex Rivera",
  role: "Senior Agent",
  initials: "AR",
  status: "Active",
});

const LEAD_TOKEN = signSessionToken({
  id: "00000000-0000-4000-8000-000000000002",
  email: "sarah@synthetix.io",
  fullName: "Sarah Jenkins",
  role: "Team Lead",
  initials: "SJ",
  status: "Active",
});

describe("Admin-managed user creation & blocked public registration", () => {
  const app = createApp();

  it("blocks public registration endpoints", async () => {
    await request(app)
      .post("/api/v1/auth/register")
      .send({ name: "Evil", email: "evil@example.com", password: "Password123456!" })
      .expect(404);

    await request(app)
      .post("/api/v1/auth/signup")
      .send({ name: "Evil", email: "evil@example.com", password: "Password123456!" })
      .expect(404);
  });

  it("allows existing users to log in and rejects invalid credentials", async () => {
    await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "alex@synthetix.io", password: "wrong-password" })
      .expect(401);

    const ok = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "alex@synthetix.io", password: "password123" })
      .expect(200);
    expect(ok.body.user.email).toBe("alex@synthetix.io");
    expect(ok.body.accessToken).toBeTruthy();
    expect(ok.body.refreshToken).toBeTruthy();
  });

  it("rejects account creation by non-admin users (401 unauthenticated, 403 agent/lead)", async () => {
    await request(app)
      .post("/api/v1/auth/users")
      .send({ name: "New", email: "new@synthetix.io", role: "agent" })
      .expect(401);

    await request(app)
      .post("/api/v1/auth/users")
      .set("Authorization", `Bearer ${AGENT_TOKEN}`)
      .send({ name: "New", email: "new@synthetix.io", role: "agent" })
      .expect(403);

    await request(app)
      .post("/api/v1/auth/users")
      .set("Authorization", `Bearer ${LEAD_TOKEN}`)
      .send({ name: "New", email: "new@synthetix.io", role: "agent" })
      .expect(403);
  });

  it("allows admin/owner to create employee accounts, blocks duplicates, and never exposes passwordHash", async () => {
    const email = "employee.one@synthetix.io";
    const created = await request(app)
      .post("/api/v1/auth/users")
      .set("Authorization", `Bearer ${OWNER_TOKEN}`)
      .send({
        name: "Employee One",
        email,
        role: "agent",
        password: "StrongPassword123!",
      })
      .expect(201);

    expect(created.body.data.email).toBe(email);
    expect(created.body.data.role.slug).toBe("agent");
    expect(created.body.data.passwordHash).toBeUndefined();

    // Newly created employee can log in with the hashed password
    await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password: "StrongPassword123!" })
      .expect(200);

    // Duplicate email is rejected
    await request(app)
      .post("/api/v1/auth/users")
      .set("Authorization", `Bearer ${OWNER_TOKEN}`)
      .send({
        name: "Employee Dup",
        email,
        role: "agent",
      })
      .expect(409);

    // Suspend & reactivate workflow
    const userId = created.body.data.id as string;
    await request(app)
      .post(`/api/v1/auth/users/${userId}/suspend`)
      .set("Authorization", `Bearer ${OWNER_TOKEN}`)
      .expect(200);

    await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password: "StrongPassword123!" })
      .expect(403);

    await request(app)
      .post(`/api/v1/auth/users/${userId}/reactivate`)
      .set("Authorization", `Bearer ${OWNER_TOKEN}`)
      .expect(200);
  });

  it("rejects unauthorized role escalation", async () => {
    const ownerRole = await repositories.roles.findBySlug("owner");
    expect(ownerRole).toBeTruthy();

    await request(app)
      .patch("/api/v1/auth/users/00000000-0000-4000-8000-000000000001")
      .set("Authorization", `Bearer ${AGENT_TOKEN}`)
      .send({ roleId: ownerRole!.id })
      .expect(403);
  });
});
