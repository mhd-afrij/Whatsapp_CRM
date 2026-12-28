import { getSupabaseAdminClient } from "../config/supabase";
import type {
  RoleRepository,
  UserRecord,
  UserRepository,
  UserStatus,
} from "./types";

const DEFAULT_ORGANIZATION_ID = "00000000-0000-4000-8000-000000000100";

interface CrmUserRow {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  role: string;
  initials: string;
  status: string;
  created_at: string;
  default_organization_id?: string | null;
}

function normalizeRoleSlug(rawRole: string | undefined): string {
  const normalized = (rawRole ?? "").trim().toLowerCase().replace(/\s+/g, "_");
  if (normalized === "owner") return "owner";
  if (normalized === "administrator" || normalized === "admin") {
    return "administrator";
  }
  if (normalized === "team_lead" || normalized === "manager") {
    return "team_lead";
  }
  return "agent";
}

function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (!first) return "UR";
  if (!last || parts.length === 1) return first.slice(0, 2).toUpperCase();
  return `${first[0] ?? ""}${last[0] ?? ""}`.toUpperCase() || "UR";
}

export class SupabaseUserRepository implements UserRepository {
  constructor(private readonly roles: RoleRepository) {}

  private async toUserRecord(row: CrmUserRow): Promise<UserRecord> {
    const slug = normalizeRoleSlug(row.role);
    const role =
      (await this.roles.findBySlug(slug)) ??
      (await this.roles.findBySlug("agent"));
    if (!role) {
      throw new Error(`System role '${slug}' is missing`);
    }
    const createdAt = new Date(row.created_at);
    const status: UserStatus =
      row.status.trim().toLowerCase() === "active" ? "active" : "suspended";

    return {
      id: row.id,
      email: row.email.trim().toLowerCase(),
      name: row.full_name,
      passwordHash: row.password_hash || null,
      roleId: role.id,
      status,
      createdAt,
      updatedAt: createdAt,
    };
  }

  async findById(id: string): Promise<UserRecord | null> {
    const db = getSupabaseAdminClient();
    const { data, error } = await db
      .from("crm_users")
      .select(
        "id,email,password_hash,full_name,role,initials,status,created_at,default_organization_id",
      )
      .eq("id", id)
      .maybeSingle();

    if (error) {
      throw new Error(`Supabase crm_users.findById failed: ${error.message}`);
    }
    return data ? this.toUserRecord(data as CrmUserRow) : null;
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    const db = getSupabaseAdminClient();
    const normalized = email.trim().toLowerCase();
    const { data, error } = await db
      .from("crm_users")
      .select(
        "id,email,password_hash,full_name,role,initials,status,created_at,default_organization_id",
      )
      .ilike("email", normalized)
      .maybeSingle();

    if (error) {
      throw new Error(
        `Supabase crm_users.findByEmail failed: ${error.message}`,
      );
    }
    return data ? this.toUserRecord(data as CrmUserRow) : null;
  }

  async list(): Promise<UserRecord[]> {
    const db = getSupabaseAdminClient();
    const { data, error } = await db
      .from("crm_users")
      .select(
        "id,email,password_hash,full_name,role,initials,status,created_at,default_organization_id",
      )
      .order("created_at", { ascending: true });

    if (error) {
      throw new Error(`Supabase crm_users.list failed: ${error.message}`);
    }
    const rows = (data ?? []) as CrmUserRow[];
    if (rows.length === 0) return [];

    // Eager-load all roles once instead of querying per user row
    const allRoles = await this.roles.list();
    const roleBySlug = new Map(allRoles.map((r) => [r.slug, r]));
    const fallbackRole = roleBySlug.get("agent");

    return rows.map((row) => {
      const slug = normalizeRoleSlug(row.role);
      const role = roleBySlug.get(slug) ?? fallbackRole;
      if (!role) {
        throw new Error(`System role '${slug}' is missing`);
      }
      const createdAt = new Date(row.created_at);
      const status: UserStatus =
        row.status.trim().toLowerCase() === "active" ? "active" : "suspended";
      return {
        id: row.id,
        email: row.email.trim().toLowerCase(),
        name: row.full_name,
        passwordHash: row.password_hash || null,
        roleId: role.id,
        status,
        createdAt,
        updatedAt: createdAt,
      };
    });
  }

  async create(input: {
    id?: string;
    email: string;
    name: string;
    passwordHash: string | null;
    roleId: string;
    status: UserStatus;
    now: Date;
  }): Promise<UserRecord> {
    const db = getSupabaseAdminClient();
    const role = await this.roles.findById(input.roleId);
    if (!role) {
      throw new Error(`Unknown roleId '${input.roleId}'`);
    }

    const payload: Record<string, unknown> = {
      email: input.email.trim().toLowerCase(),
      password_hash: input.passwordHash ?? "",
      full_name: input.name.trim(),
      role: role.name,
      initials: computeInitials(input.name),
      status: input.status === "active" ? "Active" : "Suspended",
      default_organization_id: DEFAULT_ORGANIZATION_ID,
      created_at: input.now.toISOString(),
    };
    if (input.id) {
      payload.id = input.id;
    }

    const { data, error } = await db
      .from("crm_users")
      .insert(payload)
      .select(
        "id,email,password_hash,full_name,role,initials,status,created_at,default_organization_id",
      )
      .single();

    if (error || !data) {
      throw new Error(
        `Supabase crm_users.create failed: ${error?.message ?? "unknown error"}`,
      );
    }

    const created = data as CrmUserRow;
    const { error: membershipError } = await db
      .from("organization_memberships")
      .upsert(
        {
          organization_id: DEFAULT_ORGANIZATION_ID,
          user_id: created.id,
          role_slug: role.slug,
          is_default: true,
          status: input.status === "active" ? "active" : "suspended",
        },
        { onConflict: "organization_id,user_id" },
      );

    if (membershipError) {
      throw new Error(
        `Supabase organization_memberships.upsert failed: ${membershipError.message}`,
      );
    }

    return this.toUserRecord(created);
  }

  async update(
    id: string,
    patch: {
      name?: string;
      passwordHash?: string;
      roleId?: string;
      status?: UserStatus;
      now: Date;
    },
  ): Promise<UserRecord | null> {
    const db = getSupabaseAdminClient();
    const updates: Record<string, unknown> = {};

    if (patch.name !== undefined) {
      updates.full_name = patch.name.trim();
      updates.initials = computeInitials(patch.name);
    }
    if (patch.passwordHash !== undefined) {
      updates.password_hash = patch.passwordHash;
    }
    if (patch.roleId !== undefined) {
      const role = await this.roles.findById(patch.roleId);
      if (!role) {
        throw new Error(`Unknown roleId '${patch.roleId}'`);
      }
      updates.role = role.name;
    }
    if (patch.status !== undefined) {
      updates.status = patch.status === "active" ? "Active" : "Suspended";
    }

    if (Object.keys(updates).length === 0) {
      return this.findById(id);
    }

    const { data, error } = await db
      .from("crm_users")
      .update(updates)
      .eq("id", id)
      .select(
        "id,email,password_hash,full_name,role,initials,status,created_at,default_organization_id",
      )
      .maybeSingle();

    if (error) {
      throw new Error(`Supabase crm_users.update failed: ${error.message}`);
    }
    return data ? this.toUserRecord(data as CrmUserRow) : null;
  }

  async delete(id: string): Promise<void> {
    const db = getSupabaseAdminClient();
    const { error } = await db.from("crm_users").delete().eq("id", id);
    if (error) {
      throw new Error(`Supabase crm_users.delete failed: ${error.message}`);
    }
  }

  async countActiveByRole(roleSlug: string): Promise<number> {
    const users = await this.list();
    const role = await this.roles.findBySlug(roleSlug);
    if (!role) {
      return 0;
    }
    return users.filter((u) => u.roleId === role.id && u.status === "active")
      .length;
  }
}
