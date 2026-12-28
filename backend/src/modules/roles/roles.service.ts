import { repositories } from "../../data";
import type { RoleRecord } from "../../data/types";
import { AppError } from "../auth/errors";
import { isPermission } from "../auth/permissions";

export const MAX_ROLE_NAME_LENGTH = 80;

export function slugify(name: string): string {
  if (name.length > 256) {
    throw new AppError(
      400,
      "invalid_role_name",
      `Role name must not exceed ${MAX_ROLE_NAME_LENGTH} characters`,
    );
  }
  const raw = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_");
  let start = 0;
  let end = raw.length;
  while (start < end && raw[start] === "_") start++;
  while (end > start && raw[end - 1] === "_") end--;
  return raw.slice(start, end);
}

function validatePermissions(permissions: string[]): void {
  const invalid = permissions.filter((permission) => !isPermission(permission));
  if (invalid.length > 0) {
    throw new AppError(
      400,
      "invalid_permission",
      `Unknown permission: ${invalid.join(", ")}`,
    );
  }
}

function assertCanGrant(actorPermissions: string[], permissions: string[]): void {
  if (!permissions.every((permission) => actorPermissions.includes(permission))) {
    throw new AppError(
      403,
      "cannot_grant_permission",
      "You cannot grant a permission you do not hold",
    );
  }
}

export async function listRoles(): Promise<RoleRecord[]> {
  return repositories.roles.list();
}

export async function createRole(
  actorPermissions: string[],
  input: { name: string; permissions: string[] },
  now = new Date(),
): Promise<RoleRecord> {
  validatePermissions(input.permissions);
  assertCanGrant(actorPermissions, input.permissions);

  const trimmedName = input.name.trim();
  if (!trimmedName || trimmedName.length > MAX_ROLE_NAME_LENGTH) {
    throw new AppError(
      400,
      "invalid_role_name",
      `Role name must be between 1 and ${MAX_ROLE_NAME_LENGTH} characters`,
    );
  }

  const slug = slugify(trimmedName);
  if (!slug) {
    throw new AppError(400, "invalid_role_name", "Role name is invalid");
  }
  if (await repositories.roles.findBySlug(slug)) {
    throw new AppError(409, "role_exists", "A role with that name already exists");
  }

  return repositories.roles.create({
    name: input.name.trim(),
    slug,
    isSystem: false,
    permissions: input.permissions,
    now,
  });
}

export function computeRoleDiff(
  previousPermissions: string[],
  nextPermissions: string[],
): { added: string[]; removed: string[] } {
  const prevSet = new Set(previousPermissions);
  const nextSet = new Set(nextPermissions);
  return {
    added: nextPermissions.filter((p) => !prevSet.has(p)),
    removed: previousPermissions.filter((p) => !nextSet.has(p)),
  };
}

export async function duplicateRole(
  actorPermissions: string[],
  sourceRoleId: string,
  name?: string,
  now = new Date(),
): Promise<RoleRecord> {
  const source = await repositories.roles.findById(sourceRoleId);
  if (!source) {
    throw new AppError(404, "role_not_found", "Role not found");
  }
  const nextName = (name?.trim() || `${source.name} Copy`).slice(0, 80);
  return createRole(
    actorPermissions,
    { name: nextName, permissions: source.permissions },
    now,
  );
}

export async function deleteRole(roleId: string): Promise<void> {
  const role = await repositories.roles.findById(roleId);
  if (!role) {
    throw new AppError(404, "role_not_found", "Role not found");
  }
  if (role.isSystem) {
    throw new AppError(403, "system_role_immutable", "System roles cannot be deleted");
  }
  const users = await repositories.users.list();
  const assignedCount = users.filter((u) => u.roleId === roleId).length;
  if (assignedCount > 0) {
    throw new AppError(
      409,
      "role_in_use",
      `Cannot delete role while ${assignedCount} member(s) are assigned to it`,
    );
  }
  await repositories.roles.delete(roleId);
}

export async function updateRole(
  actorPermissions: string[],
  roleId: string,
  patch: { name?: string; permissions?: string[] },
): Promise<RoleRecord> {
  const role = await repositories.roles.findById(roleId);
  if (!role) {
    throw new AppError(404, "role_not_found", "Role not found");
  }
  if (role.isSystem) {
    throw new AppError(403, "system_role_immutable", "System roles cannot be edited");
  }

  if (patch.name !== undefined) {
    const trimmedName = patch.name.trim();
    if (!trimmedName || trimmedName.length > MAX_ROLE_NAME_LENGTH) {
      throw new AppError(
        400,
        "invalid_role_name",
        `Role name must be between 1 and ${MAX_ROLE_NAME_LENGTH} characters`,
      );
    }
  }

  if (patch.permissions) {
    validatePermissions(patch.permissions);
    assertCanGrant(actorPermissions, patch.permissions);
  }

  const updated = await repositories.roles.update(roleId, {
    ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
    ...(patch.permissions !== undefined
      ? { permissions: patch.permissions }
      : {}),
  });
  if (!updated) {
    throw new AppError(404, "role_not_found", "Role not found");
  }
  return updated;
}
