import request from "supertest";

import { createApp } from "../../app";
import { initializeAuth, signSessionToken } from "../auth/auth.service";

const OWNER_TOKEN = signSessionToken({
  id: "00000000-0000-4000-8000-000000000003",
  email: "admin@synthetix.io",
  fullName: "MBM Afrij",
  role: "Owner",
  initials: "MA",
  status: "Active",
});

const AGENT_TOKEN = signSessionToken({
  id: "00000000-0000-4000-8000-000000000001",
  email: "alex@synthetix.io",
  fullName: "Alex Rivera",
  role: "Agent",
  initials: "AR",
  status: "Active",
});

describe("Team Management API (/api/v1/team)", () => {
  const app = createApp();
  let createdAgentId = "";
  let createdAgentToken = AGENT_TOKEN;

  beforeAll(async () => {
    await initializeAuth();
    const rolesRes = await request(app)
      .get("/api/v1/auth/roles")
      .set("Authorization", `Bearer ${OWNER_TOKEN}`);
    const agentRole = (rolesRes.body.data as { id: string; slug: string }[]).find(
      (r) => r.slug === "agent",
    );
    const createRes = await request(app)
      .post("/api/v1/auth/users")
      .set("Authorization", `Bearer ${OWNER_TOKEN}`)
      .send({
        name: "Maya Lin",
        email: `maya.teamtest.${Date.now()}@synthetix.io`,
        roleId: agentRole!.id,
        password: "Password123!",
      })
      .expect(201);
    createdAgentId = createRes.body.data.id;
    createdAgentToken = signSessionToken({
      id: createdAgentId,
      email: createRes.body.data.email,
      fullName: "Maya Lin",
      role: "Agent",
      initials: "ML",
      status: "Active",
    });
  });

  it("enforces authentication and RBAC on team overview and export", async () => {
    await request(app).get("/api/v1/team/overview").expect(401);

    await request(app)
      .get("/api/v1/team/overview")
      .set("Authorization", `Bearer ${AGENT_TOKEN}`)
      .expect(403);

    await request(app)
      .get("/api/v1/team/export")
      .set("Authorization", `Bearer ${AGENT_TOKEN}`)
      .expect(403);
  });

  it("returns enriched team overview for authorized owner", async () => {
    const res = await request(app)
      .get("/api/v1/team/overview")
      .set("Authorization", `Bearer ${OWNER_TOKEN}`)
      .expect(200);

    expect(res.body.data.summary).toBeDefined();
    expect(typeof res.body.data.summary.totalEmployees).toBe("number");
    expect(Array.isArray(res.body.data.employees)).toBe(true);
    expect(Array.isArray(res.body.data.teams)).toBe(true);
    expect(Array.isArray(res.body.data.departments)).toBe(true);
  });

  it("allows an authenticated agent to update their own availability", async () => {
    const res = await request(app)
      .patch("/api/v1/team/me/availability")
      .set("Authorization", `Bearer ${createdAgentToken}`)
      .send({ availability: "away" })
      .expect(200);

    expect(res.body.data.availability).toBe("away");

    await request(app)
      .patch("/api/v1/team/me/availability")
      .set("Authorization", `Bearer ${createdAgentToken}`)
      .send({ availability: "online" })
      .expect(200);
  });

  it("prevents deleting a team with active members unless a transfer team is specified", async () => {
    const createA = await request(app)
      .post("/api/v1/team/teams")
      .set("Authorization", `Bearer ${OWNER_TOKEN}`)
      .send({
        name: "QA Team Alpha",
        memberIds: ["00000000-0000-4000-8000-000000000001"],
      })
      .expect(201);

    const createB = await request(app)
      .post("/api/v1/team/teams")
      .set("Authorization", `Bearer ${OWNER_TOKEN}`)
      .send({ name: "QA Team Beta" })
      .expect(201);

    const teamAId = createA.body.data.id;
    const teamBId = createB.body.data.id;

    // Deleting team A without transferToTeamId must return 409
    await request(app)
      .delete(`/api/v1/team/teams/${teamAId}`)
      .set("Authorization", `Bearer ${OWNER_TOKEN}`)
      .expect(409);

    // Deleting team A with transferToTeamId transfers members and succeeds
    await request(app)
      .delete(`/api/v1/team/teams/${teamAId}?transferToTeamId=${teamBId}`)
      .set("Authorization", `Bearer ${OWNER_TOKEN}`)
      .expect(200);

    // Clean up team B
    await request(app)
      .delete(`/api/v1/team/teams/${teamBId}?transferToTeamId=00000000-0000-4000-8000-000000000301`)
      .set("Authorization", `Bearer ${OWNER_TOKEN}`)
      .expect(200);
  });

  it("supports conversation assignment and records assignment history", async () => {
    const convRes = await request(app)
      .get("/api/v1/team/conversations")
      .set("Authorization", `Bearer ${OWNER_TOKEN}`)
      .expect(200);

    const convId = convRes.body.items?.[0]?.id ?? convRes.body.data?.[0]?.id;
    expect(convId).toBeTruthy();

    const assignRes = await request(app)
      .post("/api/v1/team/assignments")
      .set("Authorization", `Bearer ${OWNER_TOKEN}`)
      .send({
        conversationId: convId,
        mode: "manual",
        targetUserId: createdAgentId,
        reason: "Routing test",
      })
      .expect(200);

    expect(assignRes.body.data.assignedTo).toBe("Maya Lin");

    const histRes = await request(app)
      .get("/api/v1/team/assignments/history")
      .set("Authorization", `Bearer ${OWNER_TOKEN}`)
      .expect(200);

    expect(
      histRes.body.data.some((h: { conversationId: string }) => h.conversationId === convId),
    ).toBe(true);
  });

  it("distinguishes unavailable performance metrics from zero", async () => {
    const res = await request(app)
      .get("/api/v1/team/analytics?range=30d")
      .set("Authorization", `Bearer ${OWNER_TOKEN}`)
      .expect(200);

    expect(Array.isArray(res.body.data.agents)).toBe(true);
    const firstAgent = res.body.data.agents[0];
    expect(firstAgent.firstResponseTimeSec).toBeNull();
    expect(firstAgent.csatScore).toBeNull();
  });
});
