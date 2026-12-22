import request from "supertest";

import { createApp } from "../../app";
import * as supabaseConfig from "../../config/supabase";
import { signSessionToken } from "../auth/auth.service";
import {
  DEFAULT_ORGANIZATION_ID,
  SettingsService,
} from "./settings.service";

const AGENT = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "alex@synthetix.io",
  fullName: "Alex Rivera",
  role: "Senior Agent",
  initials: "AR",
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

describe("Workspace Settings persistence, isolation & validation", () => {
  const app = createApp();

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("persists settings across service reinitialization when backed by Supabase", async () => {
    const dbStore = new Map<string, Record<string, unknown>>();
    const mockClient = {
      from: () => ({
        select: () => ({
          eq: (_col: string, orgId: string) => ({
            maybeSingle: async () => ({
              data: dbStore.get(orgId) ?? null,
              error: null,
            }),
          }),
        }),
        upsert: (row: Record<string, unknown>) => ({
          select: () => ({
            single: async () => {
              dbStore.set(String(row.organization_id), row);
              return { data: row, error: null };
            },
          }),
        }),
      }),
    };

    jest
      .spyOn(supabaseConfig, "isSupabaseAdminConfigured")
      .mockReturnValue(true);
    jest
      .spyOn(supabaseConfig, "getSupabaseAdminClient")
      .mockReturnValue(
        mockClient as unknown as ReturnType<
          typeof supabaseConfig.getSupabaseAdminClient
        >,
      );

    const firstInstance = new SettingsService();
    await firstInstance.updateSettings(
      DEFAULT_ORGANIZATION_ID,
      { workspaceName: "Persisted Org Name", slaMinutes: 25 },
      OWNER.id,
    );

    const secondInstance = new SettingsService();
    const loaded = await secondInstance.getSettings(DEFAULT_ORGANIZATION_ID);
    expect(loaded.workspaceName).toBe("Persisted Org Name");
    expect(loaded.slaMinutes).toBe(25);
  });

  it("does not silently fall back to memory when Supabase returns a database error", async () => {
    const failingClient = {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: null,
              error: { message: "connection refused" },
            }),
          }),
        }),
      }),
    };

    jest
      .spyOn(supabaseConfig, "isSupabaseAdminConfigured")
      .mockReturnValue(true);
    jest
      .spyOn(supabaseConfig, "getSupabaseAdminClient")
      .mockReturnValue(
        failingClient as unknown as ReturnType<
          typeof supabaseConfig.getSupabaseAdminClient
        >,
      );

    const service = new SettingsService();
    await expect(
      service.getSettings(DEFAULT_ORGANIZATION_ID),
    ).rejects.toMatchObject({ status: 500, code: "db_error" });
  });

  it("blocks cross-organization access (403) and enforces RBAC & strict validation", async () => {
    // Cross-org header rejected -> 403
    await request(app)
      .get("/api/v1/settings")
      .set(bearer(OWNER))
      .set("x-organization-id", "00000000-0000-4000-8000-000000000999")
      .expect(403);

    // Agent cannot modify settings -> 403
    await request(app)
      .patch("/api/v1/settings")
      .set(bearer(AGENT))
      .send({ workspaceName: "Nope" })
      .expect(403);

    // Mass-assignment / unknown key rejected -> 400
    await request(app)
      .patch("/api/v1/settings")
      .set(bearer(OWNER))
      .send({ apiKeyMasked: "hacked" })
      .expect(400);

    // Out-of-bounds slaMinutes rejected -> 400
    await request(app)
      .put("/api/v1/settings")
      .set(bearer(OWNER))
      .send({ slaMinutes: 99999 })
      .expect(400);
  });
});
