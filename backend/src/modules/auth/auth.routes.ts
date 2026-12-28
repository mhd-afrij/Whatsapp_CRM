import { Router, type Request, type Response } from "express";
import { loginRequestSchema, type AuthUser } from "@whatsapp-crm/shared";

import { env } from "../../config/env";
import { repositories } from "../../data";
import { crmRepository } from "../../db/crm.repository";
import { CSRF_COOKIE_NAME, generateCsrfToken } from "../../middleware/csrf";
import {
  inviteRateLimiter,
  loginRateLimiter,
  passwordResetRateLimiter,
} from "../../middleware/rate-limit";
import {
  acceptInvitation,
  authenticateUser,
  forceLogout,
  issueSessionForAuthUser,
  login,
  logout,
  refresh,
  requestPasswordReset,
  resetPassword,
  type SessionResult,
} from "./auth.service";
import { requireAuth, requirePermission } from "./auth.middleware";
import { AppError } from "./errors";
import { PERMISSION_MATRIX, PERMISSIONS } from "./permissions";
import { verifyAccessToken } from "./tokens";
import {
  createRole,
  deleteRole,
  duplicateRole,
  listRoles,
  updateRole,
} from "../roles/roles.service";
import {
  adminInitiatePasswordReset,
  createEmployeeAccount,
  deleteUser,
  inviteUser,
  inviteUsersFromCsv,
  listPendingInvitations,
  listUsers,
  resendInvitation,
  revokeInvitation,
  setUserStatus,
  updateUser,
} from "../users/users.service";

export const authRouter = Router();

function isCrossSiteDeployment(): boolean {
  try {
    return new URL(env.WEB_URL).origin !== new URL(env.API_URL).origin;
  } catch {
    return false;
  }
}

function baseCookieOptions() {
  const isProd = env.NODE_ENV === "production";
  const crossSite = isProd && isCrossSiteDeployment();
  return {
    secure: isProd,
    sameSite: (crossSite ? "none" : "lax") as "none" | "lax",
    path: "/",
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}

function setSessionCookies(
  request: Request,
  response: Response,
  session: SessionResult,
  rememberDevice?: boolean,
): string {
  const base = baseCookieOptions();
  const sessionMaxAgeMs = rememberDevice
    ? 1000 * 60 * 60 * 24 * 30
    : 1000 * 60 * 60 * 24 * 7;

  response.cookie("crm_session", session.accessToken, {
    ...base,
    httpOnly: true,
    maxAge: sessionMaxAgeMs,
  });

  response.cookie("crm_refresh", session.refreshToken, {
    ...base,
    httpOnly: true,
    path: "/api/v1/auth",
    maxAge: sessionMaxAgeMs,
  });

  const reqWithCookies = request as Request & {
    cookies?: Record<string, string>;
  };
  reqWithCookies.cookies = {
    ...(reqWithCookies.cookies ?? {}),
    crm_session: session.accessToken,
    crm_refresh: session.refreshToken,
  };

  return generateCsrfToken(request, response);
}

function clearSessionCookies(response: Response): void {
  const base = baseCookieOptions();
  response.clearCookie("crm_session", base);
  response.clearCookie("crm_refresh", { ...base, path: "/api/v1/auth" });
  response.clearCookie(CSRF_COOKIE_NAME, base);
}

function toAuthUser(
  user: SessionResult["user"],
  fallback?: AuthUser | null,
): AuthUser {
  if (fallback) return fallback;
  const parts = user.name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0] ?? "";
  const last = parts[parts.length - 1] ?? first;
  const initials = (first.charAt(0) + last.charAt(0)).toUpperCase() || "CR";
  return {
    id: user.id,
    email: user.email,
    fullName: user.name,
    role: user.role.name,
    initials,
    status: user.status === "active" ? "Active" : "Suspended",
  };
}

function extractRefreshToken(request: Request): string | null {
  const cookies = (request as Request & { cookies?: Record<string, string> })
    .cookies;
  if (typeof cookies?.crm_refresh === "string" && cookies.crm_refresh.trim()) {
    return cookies.crm_refresh.trim();
  }
  const bodyToken = (request.body as { refreshToken?: unknown } | undefined)
    ?.refreshToken;
  if (typeof bodyToken === "string" && bodyToken.trim()) {
    return bodyToken.trim();
  }
  return null;
}

authRouter.get("/csrf", (request: Request, response: Response) => {
  const csrfToken = generateCsrfToken(request, response);
  response.status(200).json({ csrfToken });
});

authRouter.post("/register", (_request: Request, response: Response) => {
  response.status(404).json({ error: "Public registration is disabled" });
});

authRouter.post("/signup", (_request: Request, response: Response) => {
  response.status(404).json({ error: "Public registration is disabled" });
});

authRouter.post("/login", loginRateLimiter, async (request: Request, response: Response) => {
  const parsed = loginRequestSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: "Invalid email or password format" });
    return;
  }

  let session: SessionResult;
  let authUser: AuthUser | null = null;

  const workspaceUser = await authenticateUser(
    parsed.data.email,
    parsed.data.password,
  );
  if (workspaceUser) {
    authUser = workspaceUser;
    session = await issueSessionForAuthUser(workspaceUser);
  } else {
    try {
      session = await login(parsed.data.email, parsed.data.password);
    } catch (error) {
      if (error instanceof AppError && error.status === 401) {
        response.status(401).json({ error: "Invalid work email or password" });
        return;
      }
      throw error;
    }
  }

  const csrfToken = setSessionCookies(
    request,
    response,
    session,
    parsed.data.rememberDevice,
  );
  const user = toAuthUser(session.user, authUser);

  response.status(200).json({
    user,
    token: session.accessToken,
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    expiresIn: session.expiresIn,
    csrfToken,
  });
});

authRouter.post("/logout", async (request: Request, response: Response) => {
  const refreshToken = extractRefreshToken(request);
  if (refreshToken) {
    await logout(refreshToken);
  }

  const cookies = (request as Request & { cookies?: Record<string, string> })
    .cookies;
  const header = request.headers.authorization;
  const rawAccess = header?.startsWith("Bearer ")
    ? header.slice(7).trim()
    : cookies?.crm_session;
  if (rawAccess) {
    try {
      const claims = await verifyAccessToken(rawAccess);
      await repositories.refreshTokens.revokeFamily(claims.familyId, new Date());
    } catch {
      // Ignore expired/legacy tokens during logout
    }
  }

  clearSessionCookies(response);
  response.status(200).json({ ok: true });
});

authRouter.get("/me", requireAuth, (request: Request, response: Response) => {
  const auth = request.auth!;
  const parts = auth.user.name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0] ?? "";
  const last = parts[parts.length - 1] ?? first;
  const initials = (first.charAt(0) + last.charAt(0)).toUpperCase() || "CR";

  response.status(200).json({
    user: {
      id: auth.user.id,
      email: auth.user.email,
      fullName: auth.user.name,
      role: auth.role.name,
      initials,
      status: auth.user.status === "active" ? "Active" : "Suspended",
      permissions: auth.permissions,
    },
  });
});

authRouter.post("/refresh", async (request: Request, response: Response) => {
  const token = extractRefreshToken(request);
  if (!token) {
    response.status(401).json({ error: "Refresh token required" });
    return;
  }

  const session = await refresh(token);
  const csrfToken = setSessionCookies(request, response, session, true);
  const user = toAuthUser(session.user);

  response.status(200).json({
    user,
    token: session.accessToken,
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    expiresIn: session.expiresIn,
    csrfToken,
  });
});

authRouter.post(
  "/forgot-password",
  passwordResetRateLimiter,
  async (request: Request, response: Response) => {
    const email = (request.body as { email?: unknown } | undefined)?.email;
    if (typeof email !== "string" || !email.trim()) {
      response.status(400).json({ error: "Email required" });
      return;
    }
    await requestPasswordReset(email);
    response.status(200).json({
      message:
        "If an account with that email exists, a password reset link has been sent.",
    });
  },
);

authRouter.post(
  "/reset-password",
  passwordResetRateLimiter,
  async (request: Request, response: Response) => {
    const { token, newPassword } = (request.body || {}) as {
      token?: unknown;
      newPassword?: unknown;
    };
    if (typeof token !== "string" || typeof newPassword !== "string") {
      response
        .status(400)
        .json({ error: "Reset token and new password required" });
      return;
    }
    await resetPassword(token, newPassword);
    response
      .status(200)
      .json({ message: "Password has been reset successfully." });
  },
);

authRouter.post(
  "/accept-invite",
  passwordResetRateLimiter,
  async (request: Request, response: Response) => {
    const { name, password, inviteToken } = (request.body || {}) as {
      name?: unknown;
      password?: unknown;
      inviteToken?: unknown;
    };
    if (
      typeof name !== "string" ||
      typeof password !== "string" ||
      typeof inviteToken !== "string" ||
      !name.trim()
    ) {
      response
        .status(400)
        .json({ error: "Name, password and invite token required" });
      return;
    }
    const session = await acceptInvitation(inviteToken, name.trim(), password);
    const csrfToken = setSessionCookies(request, response, session, false);
    response.status(200).json({
      message: "Account created successfully.",
      user: toAuthUser(session.user),
      token: session.accessToken,
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
      csrfToken,
    });
  },
);

authRouter.get(
  "/users",
  requireAuth,
  requirePermission("users.read"),
  async (_request: Request, response: Response) => {
    const users = await listUsers();
    response.status(200).json({ data: users });
  },
);

authRouter.post(
  "/users",
  inviteRateLimiter,
  requireAuth,
  requirePermission("users.invite"),
  async (request: Request, response: Response) => {
    const { name, email, roleId, role, password } = (request.body || {}) as {
      name?: unknown;
      email?: unknown;
      roleId?: unknown;
      role?: unknown;
      password?: unknown;
    };
    if (typeof email !== "string" || !email.trim()) {
      response.status(400).json({ error: "Email required" });
      return;
    }

    let resolvedRoleId = typeof roleId === "string" ? roleId : undefined;
    if (!resolvedRoleId && typeof role === "string") {
      const foundRole = await repositories.roles.findBySlug(role.toLowerCase());
      resolvedRoleId = foundRole?.id;
    }
    if (!resolvedRoleId) {
      const agentRole = await repositories.roles.findBySlug("agent");
      resolvedRoleId = agentRole?.id;
    }
    if (!resolvedRoleId) {
      response.status(400).json({ error: "Valid roleId required" });
      return;
    }

    if (typeof name === "string" && name.trim()) {
      const user = await createEmployeeAccount(
        request.auth!.user.id,
        request.auth!.permissions,
        {
          name: name.trim(),
          email,
          roleId: resolvedRoleId,
          ...(typeof password === "string" && password.length > 0
            ? { password }
            : {}),
        },
      );
      response.status(201).json({ data: user });
      return;
    }

    const invitation = await inviteUser(
      request.auth!.user.id,
      request.auth!.permissions,
      email,
      resolvedRoleId,
    );
    await crmRepository.addAuditLog(
      "AD",
      `Invited user (${invitation.email})`,
      `Invited by ${request.auth!.user.email}`,
      "User Invited",
    );
    response.status(201).json({ data: invitation });
  },
);

authRouter.post(
  "/users/:id/reset-password",
  requireAuth,
  requirePermission("users.update"),
  async (request: Request, response: Response) => {
    await adminInitiatePasswordReset(
      request.auth!.user.id,
      String(request.params.id),
    );
    response.status(200).json({ message: "Password reset initiated" });
  },
);

authRouter.patch(
  "/users/:id",
  requireAuth,
  requirePermission("users.update"),
  async (request: Request, response: Response) => {
    const { name, roleId } = (request.body || {}) as {
      name?: string;
      roleId?: string;
    };
    const user = await updateUser(
      request.auth!.user.id,
      request.auth!.permissions,
      String(request.params.id),
      {
        ...(name !== undefined ? { name } : {}),
        ...(roleId !== undefined ? { roleId } : {}),
      },
    );
    response.status(200).json({ data: user });
  },
);

authRouter.post(
  "/users/:id/suspend",
  requireAuth,
  requirePermission("users.suspend"),
  async (request: Request, response: Response) => {
    await setUserStatus(
      request.auth!.user.id,
      String(request.params.id),
      "suspended",
    );
    response.status(200).json({ message: "User suspended successfully" });
  },
);

authRouter.post(
  "/users/:id/reactivate",
  requireAuth,
  requirePermission("users.suspend"),
  async (request: Request, response: Response) => {
    await setUserStatus(
      request.auth!.user.id,
      String(request.params.id),
      "active",
    );
    response.status(200).json({ message: "User reactivated successfully" });
  },
);

authRouter.post(
  "/users/:id/force-logout",
  requireAuth,
  requirePermission("users.force_logout"),
  async (request: Request, response: Response) => {
    await forceLogout(String(request.params.id));
    response
      .status(200)
      .json({ message: "User force logged out successfully" });
  },
);

authRouter.delete(
  "/users/:id",
  requireAuth,
  requirePermission("users.delete"),
  async (request: Request, response: Response) => {
    const targetId = String(request.params.id);
    await deleteUser(request.auth!.user.id, targetId);
    await crmRepository.addAuditLog(
      "AD",
      `Removed user (${targetId})`,
      `Removed by ${request.auth!.user.email}`,
      "User Removed",
    );
    response.status(200).json({ deleted: true });
  },
);

authRouter.get(
  "/invitations",
  requireAuth,
  requirePermission("users.read"),
  async (_request: Request, response: Response) => {
    const invitations = await listPendingInvitations();
    response.status(200).json({ data: invitations });
  },
);

authRouter.post(
  "/invitations/:id/resend",
  inviteRateLimiter,
  requireAuth,
  requirePermission("users.invite"),
  async (request: Request, response: Response) => {
    const invitation = await resendInvitation(
      request.auth!.user.id,
      request.auth!.permissions,
      String(request.params.id),
    );
    await crmRepository.addAuditLog(
      "AD",
      `Resent invitation (${invitation.email})`,
      `Resent by ${request.auth!.user.email}`,
      "User Invited",
    );
    response.status(200).json({ data: invitation });
  },
);

authRouter.delete(
  "/invitations/:id",
  requireAuth,
  requirePermission("users.invite"),
  async (request: Request, response: Response) => {
    await revokeInvitation(String(request.params.id));
    await crmRepository.addAuditLog(
      "AD",
      `Revoked invitation (${String(request.params.id)})`,
      `Revoked by ${request.auth!.user.email}`,
      "User Invite Revoked",
    );
    response.status(200).json({ revoked: true });
  },
);

authRouter.post(
  "/users/bulk-invite",
  requireAuth,
  requirePermission("users.invite"),
  async (request: Request, response: Response) => {
    const { csvData } = (request.body || {}) as { csvData?: unknown };
    if (typeof csvData !== "string" || !csvData.trim()) {
      response.status(400).json({ error: "CSV data required" });
      return;
    }
    const results = await inviteUsersFromCsv(
      request.auth!.user.id,
      request.auth!.permissions,
      csvData,
    );
    response.status(200).json({ data: results });
  },
);

authRouter.get(
  "/roles",
  requireAuth,
  requirePermission("roles.read"),
  async (_request: Request, response: Response) => {
    const roles = await listRoles();
    response.status(200).json({ data: roles });
  },
);

authRouter.post(
  "/roles",
  requireAuth,
  requirePermission("roles.manage"),
  async (request: Request, response: Response) => {
    const { name, permissions } = (request.body || {}) as {
      name?: unknown;
      permissions?: unknown;
    };
    if (typeof name !== "string" || !name.trim()) {
      response.status(400).json({ error: "Role name required" });
      return;
    }
    const role = await createRole(request.auth!.permissions, {
      name,
      permissions: Array.isArray(permissions)
        ? permissions.filter((p): p is string => typeof p === "string")
        : [],
    });
    response.status(201).json({ data: role });
  },
);

authRouter.patch(
  "/roles/:id",
  requireAuth,
  requirePermission("roles.manage"),
  async (request: Request, response: Response) => {
    const { name, permissions } = (request.body || {}) as {
      name?: string;
      permissions?: string[];
    };
    const role = await updateRole(
      request.auth!.permissions,
      String(request.params.id),
      {
        ...(name !== undefined ? { name } : {}),
        ...(permissions !== undefined ? { permissions } : {}),
      },
    );
    response.status(200).json({ data: role });
  },
);

authRouter.post(
  "/roles/:id/duplicate",
  requireAuth,
  requirePermission("roles.manage"),
  async (request: Request, response: Response) => {
    const { name } = (request.body || {}) as { name?: string };
    const role = await duplicateRole(
      request.auth!.permissions,
      String(request.params.id),
      name,
    );
    await crmRepository.addAuditLog(
      "AD",
      `Duplicated role (${role.name})`,
      `Duplicated by ${request.auth!.user.email}`,
      "Role Created",
    );
    response.status(201).json({ data: role });
  },
);

authRouter.delete(
  "/roles/:id",
  requireAuth,
  requirePermission("roles.manage"),
  async (request: Request, response: Response) => {
    const roleId = String(request.params.id);
    await deleteRole(roleId);
    await crmRepository.addAuditLog(
      "AD",
      `Deleted custom role (${roleId})`,
      `Deleted by ${request.auth!.user.email}`,
      "Role Deleted",
    );
    response.status(200).json({ deleted: true });
  },
);

authRouter.get(
  "/permissions",
  requireAuth,
  requirePermission("roles.read"),
  (_request: Request, response: Response) => {
    response.status(200).json({
      data: [...PERMISSIONS],
      matrix: PERMISSION_MATRIX,
    });
  },
);

authRouter.get(
  "/sessions",
  requireAuth,
  async (request: Request, response: Response) => {
    const auth = request.auth!;
    const active = await repositories.refreshTokens.listActiveForUser(
      auth.user.id,
      new Date(),
    );
    const sessions = active.map((token) => ({
      id: token.id,
      familyId: token.familyId,
      createdAt: token.createdAt.toISOString(),
      lastUsedAt: token.lastUsedAt.toISOString(),
      expiresAt: token.expiresAt.toISOString(),
      isCurrent: auth.familyId ? token.familyId === auth.familyId : false,
    }));
    response.status(200).json({ data: sessions });
  },
);

authRouter.delete(
  "/sessions/:id",
  requireAuth,
  async (request: Request, response: Response) => {
    const auth = request.auth!;
    const sessionId = String(request.params.id);
    const active = await repositories.refreshTokens.listActiveForUser(
      auth.user.id,
      new Date(),
    );
    const target = active.find((t) => t.id === sessionId);
    if (!target) {
      response.status(404).json({ error: "Session not found" });
      return;
    }
    await repositories.refreshTokens.revokeById(target.id, new Date());
    await crmRepository.addAuditLog(
      "SE",
      "Signed out session",
      `Session ${target.id.slice(0, 8)} revoked by ${auth.user.email}`,
      "Security",
    );
    response.status(200).json({ revoked: true });
  },
);

authRouter.post(
  "/sessions/revoke-others",
  requireAuth,
  async (request: Request, response: Response) => {
    const auth = request.auth!;
    const now = new Date();
    const active = await repositories.refreshTokens.listActiveForUser(
      auth.user.id,
      now,
    );
    let revokedCount = 0;
    for (const token of active) {
      if (!auth.familyId || token.familyId !== auth.familyId) {
        await repositories.refreshTokens.revokeById(token.id, now);
        revokedCount += 1;
      }
    }
    await crmRepository.addAuditLog(
      "SE",
      "Signed out all other sessions",
      `${revokedCount} session(s) revoked by ${auth.user.email}`,
      "Security",
    );
    response.status(200).json({ revokedCount });
  },
);
