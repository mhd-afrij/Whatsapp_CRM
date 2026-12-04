import { createHmac, timingSafeEqual } from "node:crypto";
import type { AuthUser } from "@whatsapp-crm/shared";

import { env } from "../../config/env";
import {
  getSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "../../config/supabase";

interface SeedUser extends AuthUser {
  password: string;
}

const SEED_USERS: SeedUser[] = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    email: "alex@synthetix.io",
    password: "password123",
    fullName: "Alex Rivera",
    role: "Senior Agent",
    initials: "AR",
    status: "Active",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    email: "sarah@synthetix.io",
    password: "password123",
    fullName: "Sarah Jenkins",
    role: "Team Lead",
    initials: "SJ",
    status: "Active",
  },
];

function getSigningSecret(): string {
  return (
    env.JWT_ACCESS_SECRET ??
    "synthetix-dev-fallback-secret-change-in-production"
  );
}

export function signSessionToken(user: AuthUser): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      initials: user.initials,
      status: user.status,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
    }),
  ).toString("base64url");

  const sig = createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");

  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): AuthUser | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const payload = parts[0] ?? "";
  const sig = parts[1] ?? "";

  const expectedSig = createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as AuthUser & { sub: string; exp: number };

    if (typeof decoded.exp !== "number" || decoded.exp < Date.now()) {
      return null;
    }

    return {
      id: decoded.sub,
      email: decoded.email,
      fullName: decoded.fullName,
      role: decoded.role,
      initials: decoded.initials,
      status: decoded.status,
    };
  } catch {
    return null;
  }
}

export async function authenticateUser(
  email: string,
  password: string,
): Promise<AuthUser | null> {
  const normalizedEmail = email.trim().toLowerCase();

  // 1. Try Supabase Auth if configured
  if (isSupabaseAdminConfigured()) {
    try {
      const supabase = getSupabaseAdminClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });
      if (!error && data.user) {
        const meta = data.user.user_metadata ?? {};
        const fullName =
          (meta.full_name as string | undefined) ??
          normalizedEmail.split("@")[0] ??
          normalizedEmail;
        const nameParts = fullName.trim().split(/\s+/).filter(Boolean);
        const first = nameParts[0] ?? "";
        const last = nameParts[nameParts.length - 1] ?? first;
        const initials = (first.charAt(0) + last.charAt(0)).toUpperCase();
        return {
          id: data.user.id,
          email: data.user.email ?? normalizedEmail,
          fullName,
          role: (meta.role as string | undefined) ?? "Senior Agent",
          initials,
          status: "Active",
        };
      }
    } catch {
      // Fall through to workspace seed check
    }
  }

  // 2. Workspace seeded accounts fallback
  const found = SEED_USERS.find(
    (u) => u.email.toLowerCase() === normalizedEmail && u.password === password,
  );
  if (!found) return null;

  return {
    id: found.id,
    email: found.email,
    fullName: found.fullName,
    role: found.role,
    initials: found.initials,
    status: found.status,
  };
}
