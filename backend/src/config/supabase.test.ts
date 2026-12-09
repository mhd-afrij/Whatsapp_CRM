import type { SupabaseClient } from "@supabase/supabase-js";

function loadSupabaseModule() {
  let loaded: typeof import("./supabase") | undefined;

  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    loaded = require("./supabase") as typeof import("./supabase");
  });

  if (!loaded) {
    throw new Error("Failed to load supabase module");
  }

  return loaded;
}

describe("supabase admin client", () => {
  it("refuses to build without a secret key", () => {
    jest.doMock("./env", () => ({
      env: {
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
      },
    }));

    const { getSupabaseAdminClient, isSupabaseAdminConfigured } =
      loadSupabaseModule();

    expect(isSupabaseAdminConfigured()).toBe(false);
    expect(() => getSupabaseAdminClient()).toThrow(/not configured/);
  });

  it("builds and reuses the admin client when configured", () => {
    jest.doMock("./env", () => ({
      env: {
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
        SUPABASE_SECRET_KEY: "sb_secret_test",
      },
    }));

    const { getSupabaseAdminClient } = loadSupabaseModule();
    const client: SupabaseClient = getSupabaseAdminClient();

    expect(client).toBeDefined();
    expect(getSupabaseAdminClient()).toBe(client);
  });
});
