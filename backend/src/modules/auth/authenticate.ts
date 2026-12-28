import { repositories } from "../../data";
import type { RoleRecord, UserRecord } from "../../data/types";
import { verifySessionToken } from "./auth.service";
import { AppError } from "./errors";
import { verifyAccessToken } from "./tokens";

export interface AuthenticatedSession {
  user: UserRecord;
  role: RoleRecord;
  familyId: string;
  permissions: string[];
}

function unauthenticated(): AppError {
  return new AppError(401, "unauthenticated", "Authentication required");
}

function roleSlugForToken(roleName: string): string {
  const normalized = roleName.toLowerCase();
  if (normalized.includes("owner")) return "owner";
  if (normalized.includes("admin")) return "administrator";
  if (normalized.includes("lead")) return "team_lead";
  return "agent";
}

/**
 * Single authentication entry point for HTTP middleware and Socket.IO.
 *
 * Accepts the CRM access JWT and, for the existing seeded workspace login,
 * the signed session token issued by /api/v1/auth/login. The legacy token is
 * only trusted after its HMAC signature and expiry are verified, and the
 * user/role are re-checked against the repository when present.
 */
export async function authenticateRawToken(
  rawToken: string | null | undefined,
): Promise<AuthenticatedSession> {
  const token = rawToken?.trim();
  if (!token) throw unauthenticated();

  let claims: Awaited<ReturnType<typeof verifyAccessToken>> | undefined;
  try {
    claims = await verifyAccessToken(token);
  } catch {
    claims = undefined;
  }

  if (claims) {
    const [user, familyActive] = await Promise.all([
      repositories.users.findById(claims.userId),
      repositories.refreshTokens.isFamilyActive(claims.familyId, new Date()),
    ]);

    if (!user || user.status !== "active" || !familyActive) {
      throw unauthenticated();
    }

    const role = await repositories.roles.findById(user.roleId);
    if (!role) {
      throw unauthenticated();
    }

    return {
      user,
      role,
      familyId: claims.familyId,
      permissions: [...role.permissions],
    };
  }

  const legacy = verifySessionToken(token);
  if (!legacy) throw unauthenticated();

  const role = await repositories.roles.findBySlug(
    roleSlugForToken(legacy.role),
  );
  if (!role) throw unauthenticated();

  const stored = await repositories.users.findById(legacy.id);
  if (stored && stored.status !== "active") throw unauthenticated();
  if (!stored && legacy.status !== "Active") throw unauthenticated();

  const user: UserRecord = stored ?? {
    id: legacy.id,
    email: legacy.email,
    name: legacy.fullName,
    passwordHash: null,
    roleId: role.id,
    status: "active",
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  return {
    user,
    role,
    familyId: "",
    permissions: [...role.permissions],
  };
}
