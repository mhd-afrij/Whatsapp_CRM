import request from "supertest";

import { createApp } from "../../app";
import {
  invalidateDashboardCache,
  resolveDateWindow,
} from "./dashboard.service";

describe("Dashboard API (/api/v1/dashboard)", () => {
  const app = createApp();

  beforeEach(() => {
    invalidateDashboardCache();
  });

  it("requires authentication", async () => {
    await request(app).get("/api/v1/dashboard/overview").expect(401);
  });

  it("returns complete real dashboard overview for authenticated owner", async () => {
    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "admin@synthetix.io", password: "password123" })
      .expect(200);

    const token = loginRes.body.accessToken as string;
    const res = await request(app)
      .get("/api/v1/dashboard/overview?range=30d")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);

    expect(res.body.meta).toMatchObject({
      range: "30d",
      scope: "org",
    });
    expect(res.body.kpis).toHaveProperty("conversations");
    expect(res.body.kpis).toHaveProperty("messaging");
    expect(res.body.kpis).toHaveProperty("contacts");
    expect(res.body.kpis).toHaveProperty("leads");
    expect(res.body.kpis).toHaveProperty("team");
    expect(res.body.kpis).toHaveProperty("followUps");
    expect(Array.isArray(res.body.accounts)).toBe(true);
    expect(Array.isArray(res.body.volumeSeries)).toBe(true);
    expect(res.body.volumeSeries.length).toBe(30);
    expect(Array.isArray(res.body.heatmap)).toBe(true);
    expect(res.body.heatmap).toHaveLength(7);
    expect(res.body.heatmap[0]).toHaveLength(24);
  });

  it("scopes agent role to mine when org-wide permission is absent", async () => {
    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "alex@synthetix.io", password: "password123" })
      .expect(200);

    const token = loginRes.body.accessToken as string;
    const res = await request(app)
      .get("/api/v1/dashboard/overview?range=7d")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);

    expect(res.body.meta.scope).toBe("mine");
    expect(res.body.volumeSeries.length).toBe(7);
  });

  it("validates query parameters and resolves date windows accurately", async () => {
    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "admin@synthetix.io", password: "password123" })
      .expect(200);

    const token = loginRes.body.accessToken as string;
    await request(app)
      .get("/api/v1/dashboard/overview?range=invalid_range")
      .set("Authorization", `Bearer ${token}`)
      .expect(400);

    const custom = resolveDateWindow(
      "custom",
      "2026-12-01",
      "2026-12-10",
      new Date("2026-12-28T12:00:00Z"),
    );
    expect(custom.fromDate.toISOString().slice(0, 10)).toBe("2026-12-01");
    expect(custom.toDate.toISOString().slice(0, 10)).toBe("2026-12-10");

    const today = resolveDateWindow(
      "today",
      undefined,
      undefined,
      new Date("2026-12-28T12:00:00Z"),
    );
    expect(today.fromDate.toISOString().slice(0, 10)).toBe("2026-12-28");
  });

  it("returns WhatsApp connection health", async () => {
    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "admin@synthetix.io", password: "password123" })
      .expect(200);

    const token = loginRes.body.accessToken as string;
    const res = await request(app)
      .get("/api/v1/dashboard/connection-health")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);

    expect(Array.isArray(res.body.accounts)).toBe(true);
  });
});
