import { repositories } from "../../data";
import type { UserStatus } from "../../data/types";
import {
  createInvitation,
  normalizeEmail,
  toPublicUser,
  type InvitationSummary,
  type PublicUser,
} from "../auth/auth.service";
import { AppError } from "../auth/errors";

export async function listUsers(): Promise<PublicUser[]> {
  const users = await repositories.users.list();
  const roles = await repositories.roles.list();
  const rolesById = new Map(roles.map((role) => [role.id, role]));

  return users.map((user) => {
    const role = rolesById.get(user.roleId);
    if (!role) {
      throw new AppError(500, "role_missing", "User role is missing");
    }
    return toPublicUser(user, role);
  });
}

export async function inviteUser(
  actorId: string,
  actorPermissions: string[],
  email: string,
  roleId: string,
  now = new Date(),
): Promise<InvitationSummary> {
  return createInvitation(actorPermissions, email, roleId, actorId, now);
}

export interface BulkInviteResult {
  created: InvitationSummary[];
  failed: { email: string; error: string }[];
}

export async function inviteUsersFromCsv(
  actorId: string,
  actorPermissions: string[],
  csv: string,
  now = new Date(),
): Promise<BulkInviteResult> {
  const rows = csv
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (rows[0]?.toLowerCase().startsWith("email")) {
    rows.shift();
  }

  const result: BulkInviteResult = { created: [], failed: [] };

  for (const row of rows) {
    const [email = "", roleSlug = ""] = row.split(",").map((part) => part.trim());
    const role = await repositories.roles.findBySlug(roleSlug);
    if (!role) {
      result.failed.push({ email, error: `Unknown role: ${roleSlug || "(empty)"}` });
      continue;
    }
    try {
      const invitation = await createInvitation(
        actorPermissions,
        email,
        role.id,
        actorId,
        now,
      );
      result.created.push(invitation);
    } catch (error) {
      result.failed.push({
        email,
        error: error instanceof AppError ? error.message : "Invitation failed",
      });
    }
  }

  return result;
}

async function requireUser(id: string) {
  const user = await repositories.users.findById(id);
  if (!user) {
    throw new AppError(404, "user_not_found", "User not found");
  }
  return user;
}

async function roleOf(userId: string) {
  const user = await requireUser(userId);
  const role = await repositories.roles.findById(user.roleId);
  if (!role) {
    throw new AppError(500, "role_missing", "User role is missing");
  }
  return { user, role };
}

async function assertNotLastOwner(userId: string) {
  const { role } = await roleOf(userId);
  if (role.slug !== "owner") {
    return;
  }
  if ((await repositories.users.countActiveByRole("owner")) <= 1) {
    throw new AppError(409, "last_owner", "The last Owner cannot be changed");
  }
}

export async function updateUser(
  actorId: string,
  actorPermissions: string[],
  targetId: string,
  patch: { name?: string; roleId?: string },
  now = new Date(),
): Promise<PublicUser> {
  const target = await requireUser(targetId);

  if (patch.roleId && patch.roleId !== target.roleId) {
    const nextRole = await repositories.roles.findById(patch.roleId);
    if (!nextRole) {
      throw new AppError(404, "role_not_found", "Role not found");
    }
    if (
      !nextRole.permissions.every((permission) =>
        actorPermissions.includes(permission),
      )
    ) {
      throw new AppError(
        403,
        "cannot_grant_permission",
        "You cannot grant a permission you do not hold",
      );
    }
    await assertNotLastOwner(targetId);
  }

  const updated = await repositories.users.update(targetId, {
    ...(patch.name !== undefined ? { name: patch.name } : {}),
    ...(patch.roleId !== undefined ? { roleId: patch.roleId } : {}),
    now,
  });
  if (!updated) {
    throw new AppError(404, "user_not_found", "User not found");
  }

  const role = await repositories.roles.findById(updated.roleId);
  if (!role) {
    throw new AppError(500, "role_missing", "User role is missing");
  }
  return toPublicUser(updated, role);
}

export async function setUserStatus(
  actorId: string,
  targetId: string,
  status: UserStatus,
  now = new Date(),
): Promise<PublicUser> {
  if (actorId === targetId) {
    throw new AppError(403, "cannot_target_self", "You cannot suspend yourself");
  }

  if (status === "suspended") {
    await assertNotLastOwner(targetId);
  }

  const updated = await repositories.users.update(targetId, { status, now });
  if (!updated) {
    throw new AppError(404, "user_not_found", "User not found");
  }
  if (status === "suspended") {
    await repositories.refreshTokens.revokeAllForUser(targetId, now);
  }

  const role = await repositories.roles.findById(updated.roleId);
  if (!role) {
    throw new AppError(500, "role_missing", "User role is missing");
  }
  return toPublicUser(updated, role);
}

export async function deleteUser(
  actorId: string,
  targetId: string,
  now = new Date(),
): Promise<void> {
  if (actorId === targetId) {
    throw new AppError(403, "cannot_target_self", "You cannot delete yourself");
  }
  await assertNotLastOwner(targetId);
  await requireUser(targetId);
  await repositories.users.delete(targetId);
  await repositories.refreshTokens.revokeAllForUser(targetId, now);
}

export function normalizeInviteEmail(email: string): string {
  return normalizeEmail(email);
}
