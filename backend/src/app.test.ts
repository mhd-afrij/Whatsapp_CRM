import request from "supertest";
import {
  liveHealthSchema,
  readyHealthSchema,
} from "@whatsapp-crm/shared";

import { createApp } from "./app";

describe("health endpoints", () => {
  const app = createApp();

  it("returns liveness status", async () => {
    const response = await request(app).get("/health").expect(200);
    const body = liveHealthSchema.parse(response.body);

    expect(body.service).toBe("whatsapp-crm-api");
    expect(body.status).toBe("ok");
  });

  it("returns readiness without exposing secrets", async () => {
    const response = await request(app)
      .get("/api/v1/health")
      .expect(200);
    const body = readyHealthSchema.parse(response.body);

    expect(["configured", "not_configured"]).toContain(
      body.checks.supabase,
    );
    expect(body.checks.socketIo).toBe("not_configured");
    expect(JSON.stringify(body)).not.toMatch(/sb_(secret|publishable)_/i);
  });

  it("returns a JSON 404 for unknown routes", async () => {
    const response = await request(app).get("/missing").expect(404);

    expect(response.body).toEqual({ error: "Not found" });
  });
});
