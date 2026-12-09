import { createHash, randomBytes } from "node:crypto";

import { env } from "../../config/env";
import { AppError } from "./errors";

const encoder = new TextEncoder();

// jose ships as ESM only; the server is CommonJS, so load it lazily.
function loadJose() {
  return import("jose");
}
let joseModule: ReturnType<typeof loadJose> | undefined;
function jose(): ReturnType<typeof loadJose> {
  joseModule ??= loadJose();
  return joseModule;
}

const UNIT_SECONDS: Record<string, number> = {
  s: 1,
  m: 60,
  h: 60 * 60,
  d: 24 * 60 * 60,
};

export function durationToSeconds(input: string): number {
  const match = /^(\d+)\s*([smhd])$/.exec(input.trim());
  if (!match) {
    throw new Error(`Unsupported duration: ${input}`);
  }
  return Number(match[1]) * UNIT_SECONDS[match[2]!]!;
}

function accessSecret(): Uint8Array {
  if (!env.JWT_ACCESS_SECRET) {
    throw new AppError(
      503,
      "auth_not_configured",
      "Authentication is not configured",
    );
  }
  return encoder.encode(env.JWT_ACCESS_SECRET);
}

export interface AccessClaims {
  userId: string;
  roleId: string;
  familyId: string;
  permissions: string[];
}

export async function signAccessToken(
  claims: AccessClaims,
  now = new Date(),
): Promise<string> {
  const { SignJWT } = await jose();
  const expiresAt = new Date(
    now.getTime() + durationToSeconds(env.JWT_ACCESS_EXPIRES_IN) * 1000,
  );
  return new SignJWT({
    roleId: claims.roleId,
    familyId: claims.familyId,
    permissions: claims.permissions,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.userId)
    .setIssuedAt(Math.floor(now.getTime() / 1000))
    .setExpirationTime(expiresAt)
    .sign(accessSecret());
}

export async function verifyAccessToken(token: string): Promise<AccessClaims> {
  try {
    const { jwtVerify } = await jose();
    const { payload } = await jwtVerify(token, accessSecret(), {
      algorithms: ["HS256"],
    });
    if (
      typeof payload.sub !== "string" ||
      typeof payload.roleId !== "string" ||
      typeof payload.familyId !== "string" ||
      !Array.isArray(payload.permissions)
    ) {
      throw new Error("Malformed token payload");
    }
    return {
      userId: payload.sub,
      roleId: payload.roleId,
      familyId: payload.familyId,
      permissions: payload.permissions.filter(
        (item): item is string => typeof item === "string",
      ),
    };
  } catch {
    throw new AppError(401, "invalid_token", "Invalid or expired token");
  }
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createOpaqueToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashToken(token) };
}

export function refreshTokenExpiry(now: Date): Date {
  return new Date(
    now.getTime() + durationToSeconds(env.JWT_REFRESH_EXPIRES_IN) * 1000,
  );
}
