import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { AuthUser } from "@whatsapp-crm/shared";

import { env } from "../../config/env";
import {
  getSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "../../config/supabase";
import { repositories } from "../../data";
import type { RoleRecord, UserRecord } from "../../data/types";
import { sendMail } from "../mail/mailer";
import { AppError } from "./errors";
import { PASSWORD_MIN_LENGTH, hashPassword, verifyPassword } from "./password";
import {
  createOpaqueToken,
  durationToSeconds,
  hashToken,
  refreshTokenExpiry,
  signAccessToken,
} from "./tokens";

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
  {
    id: "00000000-0000-4000-8000-000000000003",
    email: "admin@synthetix.io",
    password: "password123",
    fullName: "MBM Afrij",
    role: "Owner",
    initials: "MA",
    status: "Active",
  },
];

function getSigningSecret(): string {
  if (env.JWT_ACCESS_SECRET) {
    return env.JWT_ACCESS_SECRET;
  }
  if (env.NODE_ENV === "production") {
    throw new AppError(
      503,
      "auth_not_configured",
      "JWT_ACCESS_SECRET is required in production",
    );
  }
  return "synthetix-dev-fallback-secret-change-in-production";
}

export function validateAuthRuntimeConfig(config: {
  nodeEnv: string;
  jwtAccessSecret?: string | undefined;
  jwtRefreshSecret?: string | undefined;
}): void {
  if (config.nodeEnv !== "production") {
    return;
  }
  if (!config.jwtAccessSecret || config.jwtAccessSecret.trim().length < 32) {
    throw new Error(
      "JWT_ACCESS_SECRET (at least 32 characters) is required in production",
    );
  }
  if (!config.jwtRefreshSecret || config.jwtRefreshSecret.trim().length < 32) {
    throw new Error(
      "JWT_REFRESH_SECRET (at least 32 characters) is required in production",
    );
  }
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

  // 2. Workspace seeded accounts fallback (non-production only)
  if (env.NODE_ENV === "production") {
    return null;
  }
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

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  status: UserRecord["status"];
  role: {
    id: string;
    name: string;
    slug: string;
    permissions: string[];
  };
}

export interface SessionResult {
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  user: PublicUser;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function accessTokenTtlSeconds(): number {
  return durationToSeconds(env.JWT_ACCESS_EXPIRES_IN);
}

export function refreshTokenTtlMs(): number {
  return durationToSeconds(env.JWT_REFRESH_EXPIRES_IN) * 1000;
}

export function toPublicUser(user: UserRecord, role: RoleRecord): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    status: user.status,
    role: {
      id: role.id,
      name: role.name,
      slug: role.slug,
      permissions: [...role.permissions],
    },
  };
}

async function roleFor(user: UserRecord): Promise<RoleRecord> {
  const role = await repositories.roles.findById(user.roleId);
  if (!role) {
    throw new AppError(500, "role_missing", "User role is missing");
  }
  return role;
}

async function issueSession(
  user: UserRecord,
  role: RoleRecord,
  familyId: string,
  now: Date,
): Promise<SessionResult> {
  const refresh = createOpaqueToken();
  const recordId = randomUUID();

  await repositories.refreshTokens.create({
    id: recordId,
    userId: user.id,
    familyId,
    tokenHash: refresh.tokenHash,
    createdAt: now,
    lastUsedAt: now,
    expiresAt: refreshTokenExpiry(now),
    revokedAt: null,
    replacedById: null,
  });

  const accessToken = await signAccessToken(
    {
      userId: user.id,
      roleId: role.id,
      familyId,
      permissions: [...role.permissions],
    },
    now,
  );

  return {
    accessToken,
    refreshToken: refresh.token,
    tokenType: "Bearer",
    expiresIn: accessTokenTtlSeconds(),
    user: toPublicUser(user, role),
  };
}

export async function login(
  email: string,
  password: string,
  now = new Date(),
): Promise<SessionResult> {
  const user = await repositories.users.findByEmail(normalizeEmail(email));
  if (!user?.passwordHash || !(await verifyPassword(user.passwordHash, password))) {
    throw new AppError(401, "invalid_credentials", "Invalid email or password");
  }
  if (user.status !== "active") {
    throw new AppError(403, "account_suspended", "Account is suspended");
  }

  const role = await roleFor(user);
  return issueSession(user, role, randomUUID(), now);
}

function roleSlugForAuthUser(roleName: string): string {
  const normalized = roleName.toLowerCase();
  if (normalized.includes("owner")) return "owner";
  if (normalized.includes("admin")) return "administrator";
  if (normalized.includes("lead")) return "team_lead";
  return "agent";
}

/**
 * Issues a full JWT + rotating refresh-token session for an authenticated
 * workspace user (seeded or Supabase-backed), ensuring a matching user record
 * exists in the repository so refresh rotation and RBAC stay consistent.
 */
export async function issueSessionForAuthUser(
  authUser: AuthUser,
  now = new Date(),
): Promise<SessionResult> {
  const roleSlug = roleSlugForAuthUser(authUser.role);
  const role = await repositories.roles.findBySlug(roleSlug);
  if (!role) {
    throw new AppError(500, "role_missing", "User role is missing");
  }

  let user =
    (await repositories.users.findById(authUser.id)) ??
    (await repositories.users.findByEmail(normalizeEmail(authUser.email)));

  if (!user) {
    user = await repositories.users.create({
      id: authUser.id,
      email: normalizeEmail(authUser.email),
      name: authUser.fullName,
      passwordHash: null,
      roleId: role.id,
      status: authUser.status === "Active" ? "active" : "suspended",
      now,
    });
  }

  if (user.status !== "active") {
    throw new AppError(403, "account_suspended", "Account is suspended");
  }

  return issueSession(user, role, randomUUID(), now);
}

export async function refresh(
  refreshToken: string,
  now = new Date(),
): Promise<SessionResult> {
  const record = await repositories.refreshTokens.findByHash(
    hashToken(refreshToken),
  );
  if (!record) {
    throw new AppError(401, "invalid_refresh_token", "Invalid refresh token");
  }

  if (record.revokedAt) {
    if (record.replacedById) {
      // A rotated token was presented again: treat it as theft and kill the family.
      await repositories.refreshTokens.revokeFamily(record.familyId, now);
    }
    throw new AppError(401, "invalid_refresh_token", "Invalid refresh token");
  }

  if (record.expiresAt <= now) {
    await repositories.refreshTokens.revokeFamily(record.familyId, now);
    throw new AppError(401, "expired_refresh_token", "Refresh token expired");
  }

  const idleLimitMs = env.SESSION_IDLE_TIMEOUT_MINUTES * 60 * 1000;
  if (now.getTime() - record.lastUsedAt.getTime() > idleLimitMs) {
    await repositories.refreshTokens.revokeFamily(record.familyId, now);
    throw new AppError(401, "session_expired", "Session idle timeout reached");
  }

  const user = await repositories.users.findById(record.userId);
  if (!user || user.status !== "active") {
    await repositories.refreshTokens.revokeFamily(record.familyId, now);
    throw new AppError(401, "invalid_refresh_token", "Invalid refresh token");
  }

  const role = await roleFor(user);
  const next = createOpaqueToken();
  const nextId = randomUUID();

  const claimed = await repositories.refreshTokens.claimRotation(
    record.id,
    nextId,
    now,
  );
  if (!claimed) {
    await repositories.refreshTokens.revokeFamily(record.familyId, now);
    throw new AppError(401, "invalid_refresh_token", "Invalid refresh token");
  }

  await repositories.refreshTokens.create({
    id: nextId,
    userId: user.id,
    familyId: record.familyId,
    tokenHash: next.tokenHash,
    createdAt: now,
    lastUsedAt: now,
    expiresAt: refreshTokenExpiry(now),
    revokedAt: null,
    replacedById: null,
  });

  const accessToken = await signAccessToken(
    {
      userId: user.id,
      roleId: role.id,
      familyId: record.familyId,
      permissions: [...role.permissions],
    },
    now,
  );

  return {
    accessToken,
    refreshToken: next.token,
    tokenType: "Bearer",
    expiresIn: accessTokenTtlSeconds(),
    user: toPublicUser(user, role),
  };
}

export async function logout(
  refreshToken: string,
  now = new Date(),
): Promise<void> {
  const record = await repositories.refreshTokens.findByHash(
    hashToken(refreshToken),
  );
  if (record) {
    await repositories.refreshTokens.revokeFamily(record.familyId, now);
  }
}

export async function forceLogout(
  userId: string,
  now = new Date(),
): Promise<void> {
  await repositories.refreshTokens.revokeAllForUser(userId, now);
}

export async function requestPasswordReset(
  email: string,
  now = new Date(),
): Promise<void> {
  const user = await repositories.users.findByEmail(normalizeEmail(email));
  if (!user) {
    return;
  }

  const reset = createOpaqueToken();
  await repositories.passwordResets.create({
    id: randomUUID(),
    userId: user.id,
    tokenHash: reset.tokenHash,
    expiresAt: new Date(now.getTime() + PASSWORD_RESET_TTL_MS),
    usedAt: null,
    createdAt: now,
  });

  await sendMail({
    to: user.email,
    subject: "Reset your password",
    text: `Reset link (valid for 1 hour): ${env.WEB_URL}/reset-password?token=${reset.token}`,
  });
}

export async function resetPassword(
  token: string,
  password: string,
  now = new Date(),
): Promise<void> {
  if (password.length < PASSWORD_MIN_LENGTH) {
    throw new AppError(
      400,
      "weak_password",
      `Password must be at least ${PASSWORD_MIN_LENGTH} characters`,
    );
  }

  const reset = await repositories.passwordResets.findByHash(hashToken(token));
  if (!reset || reset.usedAt || reset.expiresAt <= now) {
    throw new AppError(400, "invalid_reset_token", "Invalid or expired reset token");
  }

  const claimed = await repositories.passwordResets.markUsed(reset.id, now);
  if (!claimed) {
    throw new AppError(400, "invalid_reset_token", "Invalid or expired reset token");
  }

  const passwordHash = await hashPassword(password);
  await repositories.users.update(reset.userId, { passwordHash, now });
  await repositories.refreshTokens.revokeAllForUser(reset.userId, now);
}

export interface InvitationSummary {
  id: string;
  email: string;
  roleId: string;
  expiresAt: Date;
}

export async function createInvitation(
  actorPermissions: string[],
  email: string,
  roleId: string,
  invitedBy: string,
  now = new Date(),
): Promise<InvitationSummary> {
  const normalized = normalizeEmail(email);
  const role = await repositories.roles.findById(roleId);
  if (!role) {
    throw new AppError(404, "role_not_found", "Role not found");
  }
  if (!role.permissions.every((permission) => actorPermissions.includes(permission))) {
    throw new AppError(
      403,
      "cannot_grant_permission",
      "You cannot grant a permission you do not hold",
    );
  }
  if (await repositories.users.findByEmail(normalized)) {
    throw new AppError(409, "email_in_use", "Email already belongs to a user");
  }

  const pending = await repositories.invitations.findPendingByEmail(normalized);
  if (pending && pending.expiresAt > now) {
    throw new AppError(409, "invitation_pending", "An invitation is already pending");
  }

  const token = createOpaqueToken();
  const invitation = {
    id: randomUUID(),
    email: normalized,
    roleId,
    tokenHash: token.tokenHash,
    invitedBy,
    expiresAt: new Date(now.getTime() + INVITATION_TTL_MS),
    acceptedAt: null,
    createdAt: now,
  };
  await repositories.invitations.create(invitation);

  await sendMail({
    to: normalized,
    subject: "You are invited to WhatsApp CRM",
    text: `Accept your invitation (valid for 7 days): ${env.WEB_URL}/invite?token=${token.token}`,
  });

  return {
    id: invitation.id,
    email: invitation.email,
    roleId: invitation.roleId,
    expiresAt: invitation.expiresAt,
  };
}

export async function acceptInvitation(
  token: string,
  name: string,
  password: string,
  now = new Date(),
): Promise<SessionResult> {
  if (password.length < PASSWORD_MIN_LENGTH) {
    throw new AppError(
      400,
      "weak_password",
      `Password must be at least ${PASSWORD_MIN_LENGTH} characters`,
    );
  }

  const invitation = await repositories.invitations.findByHash(hashToken(token));
  if (
    !invitation ||
    invitation.acceptedAt ||
    invitation.expiresAt <= now
  ) {
    throw new AppError(
      400,
      "invalid_invitation",
      "Invalid or expired invitation",
    );
  }

  const claimed = await repositories.invitations.markAccepted(invitation.id, now);
  if (!claimed) {
    throw new AppError(
      400,
      "invalid_invitation",
      "Invalid or expired invitation",
    );
  }

  if (await repositories.users.findByEmail(invitation.email)) {
    throw new AppError(409, "email_in_use", "Email already belongs to a user");
  }

  const role = await repositories.roles.findById(invitation.roleId);
  if (!role) {
    throw new AppError(404, "role_not_found", "Role not found");
  }

  const user = await repositories.users.create({
    email: invitation.email,
    name,
    passwordHash: await hashPassword(password),
    roleId: role.id,
    status: "active",
    now,
  });

  return issueSession(user, role, randomUUID(), now);
}

export async function initializeAuth(): Promise<void> {
  const email = env.BOOTSTRAP_OWNER_EMAIL;
  const password = env.BOOTSTRAP_OWNER_PASSWORD;
  if (!email || !password) {
    return;
  }
  if (password.length < PASSWORD_MIN_LENGTH) {
    throw new Error(
      `BOOTSTRAP_OWNER_PASSWORD must be at least ${PASSWORD_MIN_LENGTH} characters`,
    );
  }

  const normalizedEmail = normalizeEmail(email);
  const existing = await repositories.users.findByEmail(normalizedEmail);
  if (existing) {
    return;
  }

  const ownerRole = await repositories.roles.findBySlug("owner");
  if (!ownerRole) {
    throw new Error("Owner role is missing");
  }

  await repositories.users.create({
    email: normalizedEmail,
    name: "Owner",
    passwordHash: await hashPassword(password),
    roleId: ownerRole.id,
    status: "active",
    now: new Date(),
  });
}
