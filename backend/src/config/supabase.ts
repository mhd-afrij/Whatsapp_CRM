import { createAdminClient } from "@supabase/server/core";
import type { SupabaseClient } from "@supabase/supabase-js";

import { env } from "./env";

let adminClient: SupabaseClient | undefined;

export function isSupabaseConfigured(): boolean {
  return Boolean(env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY);
}

export function isSupabaseAdminConfigured(): boolean {
  return isSupabaseConfigured() && Boolean(env.SUPABASE_SECRET_KEY);
}

// Secret key: bypasses RLS. Keep it server-only and never send this client's
// credentials to the browser.
export function getSupabaseAdminClient(): SupabaseClient {
  if (!isSupabaseAdminConfigured()) {
    throw new Error(
      "Supabase admin access is not configured. Set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY on the server.",
    );
  }

  if (!adminClient) {
    adminClient = createAdminClient({
      env: {
        url: env.SUPABASE_URL!,
        secretKeys: { default: env.SUPABASE_SECRET_KEY! },
      },
    });
  }

  return adminClient;
}
