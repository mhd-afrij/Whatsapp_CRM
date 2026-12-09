import { Router, type Request, type Response } from "express";
import { loginRequestSchema } from "@whatsapp-crm/shared";

import {
  authenticateUser,
  signSessionToken,
  verifySessionToken,
} from "./auth.service";

export const authRouter = Router();

const rotateRefreshToken = async (_token: string): Promise<string> => "";
interface AuthRouteService {
  initiatePasswordReset(email: string): Promise<void>;
  confirmPasswordReset(token: string, password: string): Promise<void>;
  acceptInvite(name: string, password: string, token: string): Promise<void>;
  listUsers(): Promise<unknown[]>;
  createUser(input: { name: string; email: string; role?: string }): Promise<unknown>;
  updateUser(id: string, updates: unknown): Promise<unknown>;
  suspendUser(id: string): Promise<void>;
  reactivateUser(id: string): Promise<void>;
  forceLogoutUser(id: string): Promise<void>;
  bulkInviteUsers(csvData: string): Promise<unknown[]>;
  listRoles(): Promise<unknown[]>;
  createRole(input: { name: string; isSystem?: boolean }): Promise<unknown>;
  updateRole(id: string, updates: unknown): Promise<unknown>;
  getRole(id: string): Promise<{ isSystem?: boolean } | null>;
  deleteRole(id: string): Promise<void>;
  listPermissions(): Promise<unknown[]>;
}
const authService = {} as AuthRouteService;

function extractToken(request: Request): string | null {
  const authHeader = request.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  const cookieHeader = request.headers.cookie;
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === "crm_session") {
      return decodeURIComponent(rest.join("="));
    }
  }
  return null;
}

authRouter.post("/login", async (request: Request, response: Response) => {
  const parsed = loginRequestSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: "Invalid email or password format" });
    return;
  }

  const user = await authenticateUser(
    parsed.data.email,
    parsed.data.password,
  );
  if (!user) {
    response.status(401).json({ error: "Invalid work email or password" });
    return;
  }

  const token = signSessionToken(user);
  const maxAgeMs = parsed.data.rememberDevice
    ? 1000 * 60 * 60 * 24 * 30
    : 1000 * 60 * 60 * 24 * 7;

  response.cookie("crm_session", token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeMs,
  });

  response.status(200).json({ user, token });
});

authRouter.post("/logout", (_request: Request, response: Response) => {
  response.clearCookie("crm_session", { path: "/" });
  response.status(200).json({ ok: true });
});

authRouter.get("/me", (request: Request, response: Response) => {
  const token = extractToken(request);
  if (!token) {
    response.status(401).json({ error: "Not authenticated" });
    return;
  }
  const user = verifySessionToken(token);
  if (!user) {
    response.status(401).json({ error: "Session expired" });
    return;
  }
  response.status(200).json({ user });
});

// Refresh access token using refresh token
authRouter.post("/refresh", async (request: Request, response: Response) => {
  const { refreshToken } = request.body;
  if (!refreshToken) {
    response.status(400).json({ error: "Refresh token required" });
    return;
  }
  try {
    const newAccessToken = await rotateRefreshToken(refreshToken);
    response.status(200).json({ accessToken: newAccessToken });
  } catch (err) {
    response.status(401).json({ error: err instanceof Error ? err.message : "Invalid refresh token" });
  }
});

// Forgot password - send reset link
authRouter.post("/forgot-password", async (request: Request, response: Response) => {
  const { email } = request.body;
  if (!email) {
    response.status(400).json({ error: "Email required" });
    return;
  }
  try {
    await authService.initiatePasswordReset(email);
    response.status(200).json({ message: "If an account with that email exists, a password reset link has been sent." });
  } catch (err) {
    response.status(500).json({ error: err instanceof Error ? err.message : "Failed to process request" });
  }
});

// Reset password with token
authRouter.post("/reset-password", async (request: Request, response: Response) => {
  const { token, newPassword } = request.body;
  if (!token || !newPassword) {
    response.status(400).json({ error: "Reset token and new password required" });
    return;
  }
  if (newPassword.length < 12) {
    response.status(400).json({ error: "Password must be at least 12 characters" });
    return;
  }
  try {
    await authService.confirmPasswordReset(token, newPassword);
    response.status(200).json({ message: "Password has been reset successfully." });
  } catch (err) {
    response.status(400).json({ error: err instanceof Error ? err.message : "Invalid or expired reset token" });
  }
});

// Accept invite - set name and password from emailed link
authRouter.post("/accept-invite", async (request: Request, response: Response) => {
  const { name, password, inviteToken } = request.body;
  if (!name || !password || !inviteToken) {
    response.status(400).json({ error: "Name, password and invite token required" });
    return;
  }
  if (password.length < 12) {
    response.status(400).json({ error: "Password must be at least 12 characters" });
    return;
  }
  try {
    await authService.acceptInvite(name, password, inviteToken);
    response.status(200).json({ message: "Account created successfully. Please log in." });
  } catch (err) {
    response.status(400).json({ error: err instanceof Error ? err.message : "Failed to accept invitation" });
  }
});

// Users management
authRouter.get("/users", async (request: Request, response: Response) => {
  const token = extractToken(request);
  if (!token) {
    response.status(401).json({ error: "Not authenticated" });
    return;
  }
  try {
    const users = await authService.listUsers();
    response.status(200).json({ data: users });
  } catch (err) {
    response.status(500).json({ error: err instanceof Error ? err.message : "Failed to fetch users" });
  }
});

authRouter.post("/users", async (request: Request, response: Response) => {
  const token = extractToken(request);
  if (!token) {
    response.status(401).json({ error: "Not authenticated" });
    return;
  }
  const { name, email, role } = request.body;
  if (!name || !email) {
    response.status(400).json({ error: "Name and email required" });
    return;
  }
  try {
    const user = await authService.createUser({ name, email, role });
    response.status(201).json({ data: user });
  } catch (err) {
    response.status(500).json({ error: err instanceof Error ? err.message : "Failed to create user" });
  }
});

// Update user
authRouter.patch("/users/:id", async (request: Request, response: Response) => {
  const token = extractToken(request);
  if (!token) {
    response.status(401).json({ error: "Not authenticated" });
    return;
  }
  const { id } = request.params;
  const updates = request.body;
  try {
    const user = await authService.updateUser(String(id), updates);
    response.status(200).json({ data: user });
  } catch (err) {
    response.status(500).json({ error: err instanceof Error ? err.message : "Failed to update user" });
  }
});

// Suspend user
authRouter.post("/users/:id/suspend", async (request: Request, response: Response) => {
  const token = extractToken(request);
  if (!token) {
    response.status(401).json({ error: "Not authenticated" });
    return;
  }
  const { id } = request.params;
  try {
    await authService.suspendUser(String(id));
    response.status(200).json({ message: "User suspended successfully" });
  } catch (err) {
    response.status(500).json({ error: err instanceof Error ? err.message : "Failed to suspend user" });
  }
});

// Reactivate user
authRouter.post("/users/:id/reactivate", async (request: Request, response: Response) => {
  const token = extractToken(request);
  if (!token) {
    response.status(401).json({ error: "Not authenticated" });
    return;
  }
  const { id } = request.params;
  try {
    await authService.reactivateUser(String(id));
    response.status(200).json({ message: "User reactivated successfully" });
  } catch (err) {
    response.status(500).json({ error: err instanceof Error ? err.message : "Failed to reactivate user" });
  }
});

// Force logout user
authRouter.post("/users/:id/force-logout", async (request: Request, response: Response) => {
  const token = extractToken(request);
  if (!token) {
    response.status(401).json({ error: "Not authenticated" });
    return;
  }
  const { id } = request.params;
  try {
    await authService.forceLogoutUser(String(id));
    response.status(200).json({ message: "User force logged out successfully" });
  } catch (err) {
    response.status(500).json({ error: err instanceof Error ? err.message : "Failed to force logout user" });
  }
});

// Bulk invite users from CSV
authRouter.post("/users/bulk-invite", async (request: Request, response: Response) => {
  const token = extractToken(request);
  if (!token) {
    response.status(401).json({ error: "Not authenticated" });
    return;
  }
  const { csvData } = request.body;
  if (!csvData) {
    response.status(400).json({ error: "CSV data required" });
    return;
  }
  try {
    const results = await authService.bulkInviteUsers(csvData);
    response.status(200).json({ data: results });
  } catch (err) {
    response.status(500).json({ error: err instanceof Error ? err.message : "Failed to process bulk invitations" });
  }
});

// Roles management
authRouter.get("/roles", async (request: Request, response: Response) => {
  const token = extractToken(request);
  if (!token) {
    response.status(401).json({ error: "Not authenticated" });
    return;
  }
  try {
    const roles = await authService.listRoles();
    response.status(200).json({ data: roles });
  } catch (err) {
    response.status(500).json({ error: err instanceof Error ? err.message : "Failed to fetch roles" });
  }
});

authRouter.post("/roles", async (request: Request, response: Response) => {
  const token = extractToken(request);
  if (!token) {
    response.status(401).json({ error: "Not authenticated" });
    return;
  }
  const { name, isSystem } = request.body;
  if (!name) {
    response.status(400).json({ error: "Role name required" });
    return;
  }
  try {
    const role = await authService.createRole({ name, isSystem });
    response.status(201).json({ data: role });
  } catch (err) {
    response.status(500).json({ error: err instanceof Error ? err.message : "Failed to create role" });
  }
});

// Update role
authRouter.patch("/roles/:id", async (request: Request, response: Response) => {
  const token = extractToken(request);
  if (!token) {
    response.status(401).json({ error: "Not authenticated" });
    return;
  }
  const { id } = request.params;
  const updates = request.body;
  try {
    const role = await authService.updateRole(String(id), updates);
    response.status(200).json({ data: role });
  } catch (err) {
    response.status(500).json({ error: err instanceof Error ? err.message : "Failed to update role" });
  }
});

// Delete role (system roles protected)
authRouter.delete("/roles/:id", async (request: Request, response: Response) => {
  const token = extractToken(request);
  if (!token) {
    response.status(401).json({ error: "Not authenticated" });
    return;
  }
  const { id } = request.params;
  try {
    // Check if role is system role - prevent deletion
    const role = await authService.getRole(String(id));
    if (role?.isSystem) {
      response.status(403).json({ error: "System roles cannot be deleted" });
      return;
    }
    await authService.deleteRole(String(id));
    response.status(200).json({ message: "Role deleted successfully" });
  } catch (err) {
    response.status(500).json({ error: err instanceof Error ? err.message : "Failed to delete role" });
  }
});

// Permissions listing
authRouter.get("/permissions", async (request: Request, response: Response) => {
  const token = extractToken(request);
  if (!token) {
    response.status(401).json({ error: "Not authenticated" });
    return;
  }
  try {
    const permissions = await authService.listPermissions();
    response.status(200).json({ data: permissions });
  } catch (err) {
    response.status(500).json({ error: err instanceof Error ? err.message : "Failed to fetch permissions" });
  }
});
