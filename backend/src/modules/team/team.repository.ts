import { randomUUID } from "node:crypto";
import type {
  AgentAvailabilityStatus,
  ConversationAssignmentHistoryItem,
  EmployeeHoliday,
  EmployeeWorkingSchedule,
  TeamDepartment,
  TeamRoutingMode,
} from "@whatsapp-crm/shared";
import {
  getSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "../../config/supabase";

export interface StoredTeam {
  id: string;
  organizationId: string;
  departmentId: string | null;
  name: string;
  description: string;
  leaderUserId: string | null;
  routingMode: TeamRoutingMode;
  maxChatsPerAgent: number;
  roundRobinCursor: number;
  createdAt: string;
  updatedAt: string;
}

export interface StoredTeamMember {
  teamId: string;
  userId: string;
  isLeader: boolean;
  joinedAt: string;
}

export interface StoredEmployeeProfile {
  organizationId: string;
  userId: string;
  employeeCode: string;
  departmentId: string | null;
  availability: AgentAvailabilityStatus;
  maxActiveChats: number;
  workingSchedule: EmployeeWorkingSchedule;
  holidays: EmployeeHoliday[];
  lastActiveAt: string;
  updatedAt: string;
}

export interface StoredWhatsAppAccess {
  organizationId: string;
  accountId: string;
  userId: string;
  canSend: boolean;
  canManage: boolean;
}

export function defaultWorkingSchedule(timezone = "UTC"): EmployeeWorkingSchedule {
  return {
    timezone,
    weekly: {
      monday: { enabled: true, start: "09:00", end: "18:00", breakStart: "13:00", breakEnd: "14:00" },
      tuesday: { enabled: true, start: "09:00", end: "18:00", breakStart: "13:00", breakEnd: "14:00" },
      wednesday: { enabled: true, start: "09:00", end: "18:00", breakStart: "13:00", breakEnd: "14:00" },
      thursday: { enabled: true, start: "09:00", end: "18:00", breakStart: "13:00", breakEnd: "14:00" },
      friday: { enabled: true, start: "09:00", end: "18:00", breakStart: "13:00", breakEnd: "14:00" },
      saturday: { enabled: false, start: "10:00", end: "14:00", breakStart: "", breakEnd: "" },
      sunday: { enabled: false, start: "10:00", end: "14:00", breakStart: "", breakEnd: "" },
    },
  };
}

function isMissingRelationError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = String((err as { code?: unknown }).code ?? "");
  const message = String((err as { message?: unknown }).message ?? "").toLowerCase();
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    message.includes("does not exist") ||
    message.includes("could not find the table")
  );
}

const DEFAULT_DEPT_ID = "00000000-0000-4000-8000-000000000300";
const DEFAULT_SALES_TEAM_ID = "00000000-0000-4000-8000-000000000301";
const DEFAULT_SUPPORT_TEAM_ID = "00000000-0000-4000-8000-000000000302";

class TeamRepository {
  private departments = new Map<string, TeamDepartment>();
  private teams = new Map<string, StoredTeam>();
  private teamMembers = new Map<string, StoredTeamMember[]>(); // key: teamId
  private profiles = new Map<string, StoredEmployeeProfile>(); // key: `${orgId}:${userId}`
  private waAccess = new Map<string, StoredWhatsAppAccess[]>(); // key: `${orgId}:${userId}`
  private assignmentHistory: ConversationAssignmentHistoryItem[] = [];
  private locks = new Map<string, Promise<unknown>>();
  private seededOrgs = new Set<string>();

  private ensureMemorySeed(orgId: string): void {
    if (this.seededOrgs.has(orgId)) return;
    this.seededOrgs.add(orgId);
    const now = new Date().toISOString();

    if (![...this.departments.values()].some((d) => d.organizationId === orgId)) {
      this.departments.set(DEFAULT_DEPT_ID, {
        id: DEFAULT_DEPT_ID,
        organizationId: orgId,
        name: "Customer Operations",
        description: "Sales, support, and onboarding WhatsApp teams",
        createdAt: now,
        updatedAt: now,
      });
    }

    if (![...this.teams.values()].some((t) => t.organizationId === orgId)) {
      this.teams.set(DEFAULT_SALES_TEAM_ID, {
        id: DEFAULT_SALES_TEAM_ID,
        organizationId: orgId,
        departmentId: DEFAULT_DEPT_ID,
        name: "Sales",
        description: "Inbound WhatsApp lead qualification and deal closing",
        leaderUserId: "00000000-0000-4000-8000-000000000002",
        routingMode: "round_robin",
        maxChatsPerAgent: 10,
        roundRobinCursor: 0,
        createdAt: now,
        updatedAt: now,
      });
      this.teamMembers.set(DEFAULT_SALES_TEAM_ID, [
        {
          teamId: DEFAULT_SALES_TEAM_ID,
          userId: "00000000-0000-4000-8000-000000000002",
          isLeader: true,
          joinedAt: now,
        },
        {
          teamId: DEFAULT_SALES_TEAM_ID,
          userId: "00000000-0000-4000-8000-000000000001",
          isLeader: false,
          joinedAt: now,
        },
      ]);

      this.teams.set(DEFAULT_SUPPORT_TEAM_ID, {
        id: DEFAULT_SUPPORT_TEAM_ID,
        organizationId: orgId,
        departmentId: DEFAULT_DEPT_ID,
        name: "Support",
        description: "Customer issue resolution and SLA follow-ups",
        leaderUserId: "00000000-0000-4000-8000-000000000003",
        routingMode: "least_loaded",
        maxChatsPerAgent: 12,
        roundRobinCursor: 0,
        createdAt: now,
        updatedAt: now,
      });
      this.teamMembers.set(DEFAULT_SUPPORT_TEAM_ID, [
        {
          teamId: DEFAULT_SUPPORT_TEAM_ID,
          userId: "00000000-0000-4000-8000-000000000003",
          isLeader: true,
          joinedAt: now,
        },
      ]);
    }
  }

  async withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.locks.get(key) ?? Promise.resolve();
    const run = prev.then(fn, fn);
    const tail = run.then(
      () => undefined,
      () => undefined,
    );
    this.locks.set(key, tail);
    try {
      return await run;
    } finally {
      if (this.locks.get(key) === tail) {
        this.locks.delete(key);
      }
    }
  }

  // ---- Departments ----
  async listDepartments(orgId: string): Promise<TeamDepartment[]> {
    this.ensureMemorySeed(orgId);
    if (isSupabaseAdminConfigured()) {
      const { data, error } = await getSupabaseAdminClient()
        .from("crm_departments")
        .select("*")
        .eq("organization_id", orgId)
        .order("name", { ascending: true });
      if (!error && data) {
        return data.map((row) => ({
          id: String(row.id),
          organizationId: String(row.organization_id),
          name: String(row.name),
          description: String(row.description ?? ""),
          createdAt: String(row.created_at),
          updatedAt: String(row.updated_at),
        }));
      }
      if (error && !isMissingRelationError(error)) {
        throw error;
      }
    }
    return [...this.departments.values()]
      .filter((d) => d.organizationId === orgId)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async createDepartment(
    orgId: string,
    input: { name: string; description?: string },
  ): Promise<TeamDepartment> {
    this.ensureMemorySeed(orgId);
    const now = new Date().toISOString();
    const dept: TeamDepartment = {
      id: randomUUID(),
      organizationId: orgId,
      name: input.name.trim(),
      description: (input.description ?? "").trim(),
      createdAt: now,
      updatedAt: now,
    };

    if (isSupabaseAdminConfigured()) {
      const { data, error } = await getSupabaseAdminClient()
        .from("crm_departments")
        .insert({
          id: dept.id,
          organization_id: orgId,
          name: dept.name,
          description: dept.description,
        })
        .select("*")
        .single();
      if (!error && data) {
        return {
          id: String(data.id),
          organizationId: String(data.organization_id),
          name: String(data.name),
          description: String(data.description ?? ""),
          createdAt: String(data.created_at),
          updatedAt: String(data.updated_at),
        };
      }
      if (error && !isMissingRelationError(error)) {
        throw error;
      }
    }

    this.departments.set(dept.id, dept);
    return dept;
  }

  async deleteDepartment(orgId: string, id: string): Promise<boolean> {
    this.ensureMemorySeed(orgId);
    if (isSupabaseAdminConfigured()) {
      const { error } = await getSupabaseAdminClient()
        .from("crm_departments")
        .delete()
        .eq("organization_id", orgId)
        .eq("id", id);
      if (!error) return true;
      if (!isMissingRelationError(error)) throw error;
    }
    return this.departments.delete(id);
  }

  // ---- Teams ----
  async listTeams(orgId: string): Promise<{ teams: StoredTeam[]; members: StoredTeamMember[] }> {
    this.ensureMemorySeed(orgId);
    if (isSupabaseAdminConfigured()) {
      const client = getSupabaseAdminClient();
      const [teamsRes, membersRes] = await Promise.all([
        client
          .from("crm_teams")
          .select("*")
          .eq("organization_id", orgId)
          .order("name", { ascending: true }),
        client
          .from("crm_team_members")
          .select("*")
          .eq("organization_id", orgId),
      ]);

      if (!teamsRes.error && !membersRes.error && teamsRes.data && membersRes.data) {
        return {
          teams: teamsRes.data.map((row) => ({
            id: String(row.id),
            organizationId: String(row.organization_id),
            departmentId: row.department_id ? String(row.department_id) : null,
            name: String(row.name),
            description: String(row.description ?? ""),
            leaderUserId: row.leader_user_id ? String(row.leader_user_id) : null,
            routingMode: (row.routing_mode as TeamRoutingMode) || "manual",
            maxChatsPerAgent: Number(row.max_chats_per_agent ?? 10),
            roundRobinCursor: Number(row.round_robin_cursor ?? 0),
            createdAt: String(row.created_at),
            updatedAt: String(row.updated_at),
          })),
          members: membersRes.data.map((row) => ({
            teamId: String(row.team_id),
            userId: String(row.user_id),
            isLeader: Boolean(row.is_leader),
            joinedAt: String(row.joined_at),
          })),
        };
      }
      if (teamsRes.error && !isMissingRelationError(teamsRes.error)) {
        throw teamsRes.error;
      }
    }

    const teams = [...this.teams.values()]
      .filter((t) => t.organizationId === orgId)
      .sort((a, b) => a.name.localeCompare(b.name));
    const members: StoredTeamMember[] = [];
    for (const t of teams) {
      members.push(...(this.teamMembers.get(t.id) ?? []));
    }
    return { teams, members };
  }

  async createTeam(
    orgId: string,
    input: {
      name: string;
      description?: string;
      departmentId?: string | null;
      leaderUserId?: string | null;
      routingMode?: TeamRoutingMode;
      maxChatsPerAgent?: number;
      memberIds?: string[];
    },
  ): Promise<StoredTeam> {
    this.ensureMemorySeed(orgId);
    const now = new Date().toISOString();
    const id = randomUUID();
    const team: StoredTeam = {
      id,
      organizationId: orgId,
      departmentId: input.departmentId ?? null,
      name: input.name.trim(),
      description: (input.description ?? "").trim(),
      leaderUserId: input.leaderUserId ?? null,
      routingMode: input.routingMode ?? "manual",
      maxChatsPerAgent: Math.max(1, Math.min(200, input.maxChatsPerAgent ?? 10)),
      roundRobinCursor: 0,
      createdAt: now,
      updatedAt: now,
    };

    const memberSet = new Set(input.memberIds ?? []);
    if (team.leaderUserId) memberSet.add(team.leaderUserId);

    if (isSupabaseAdminConfigured()) {
      const client = getSupabaseAdminClient();
      const { data, error } = await client
        .from("crm_teams")
        .insert({
          id: team.id,
          organization_id: orgId,
          department_id: team.departmentId,
          name: team.name,
          description: team.description,
          leader_user_id: team.leaderUserId,
          routing_mode: team.routingMode,
          max_chats_per_agent: team.maxChatsPerAgent,
        })
        .select("*")
        .single();
      if (!error && data) {
        if (memberSet.size > 0) {
          await client.from("crm_team_members").insert(
            [...memberSet].map((userId) => ({
              organization_id: orgId,
              team_id: id,
              user_id: userId,
              is_leader: userId === team.leaderUserId,
            })),
          );
        }
        return {
          ...team,
          createdAt: String(data.created_at),
          updatedAt: String(data.updated_at),
        };
      }
      if (error && !isMissingRelationError(error)) {
        throw error;
      }
    }

    this.teams.set(id, team);
    this.teamMembers.set(
      id,
      [...memberSet].map((userId) => ({
        teamId: id,
        userId,
        isLeader: userId === team.leaderUserId,
        joinedAt: now,
      })),
    );
    return team;
  }

  async updateTeam(
    orgId: string,
    teamId: string,
    patch: {
      name?: string;
      description?: string;
      departmentId?: string | null;
      leaderUserId?: string | null;
      routingMode?: TeamRoutingMode;
      maxChatsPerAgent?: number;
      roundRobinCursor?: number;
      memberIds?: string[];
    },
  ): Promise<StoredTeam | null> {
    this.ensureMemorySeed(orgId);
    const now = new Date().toISOString();

    if (isSupabaseAdminConfigured()) {
      const client = getSupabaseAdminClient();
      const updatePayload: Record<string, unknown> = { updated_at: now };
      if (patch.name !== undefined) updatePayload.name = patch.name.trim();
      if (patch.description !== undefined) updatePayload.description = patch.description.trim();
      if (patch.departmentId !== undefined) updatePayload.department_id = patch.departmentId;
      if (patch.leaderUserId !== undefined) updatePayload.leader_user_id = patch.leaderUserId;
      if (patch.routingMode !== undefined) updatePayload.routing_mode = patch.routingMode;
      if (patch.maxChatsPerAgent !== undefined) {
        updatePayload.max_chats_per_agent = Math.max(1, Math.min(200, patch.maxChatsPerAgent));
      }
      if (patch.roundRobinCursor !== undefined) {
        updatePayload.round_robin_cursor = patch.roundRobinCursor;
      }

      const { data, error } = await client
        .from("crm_teams")
        .update(updatePayload)
        .eq("organization_id", orgId)
        .eq("id", teamId)
        .select("*")
        .single();

      if (!error && data) {
        if (patch.memberIds !== undefined) {
          const leaderId = patch.leaderUserId !== undefined
            ? patch.leaderUserId
            : (data.leader_user_id ? String(data.leader_user_id) : null);
          const nextMembers = new Set(patch.memberIds);
          if (leaderId) nextMembers.add(leaderId);
          await client
            .from("crm_team_members")
            .delete()
            .eq("organization_id", orgId)
            .eq("team_id", teamId);
          if (nextMembers.size > 0) {
            await client.from("crm_team_members").insert(
              [...nextMembers].map((userId) => ({
                organization_id: orgId,
                team_id: teamId,
                user_id: userId,
                is_leader: userId === leaderId,
              })),
            );
          }
        }
        return {
          id: String(data.id),
          organizationId: String(data.organization_id),
          departmentId: data.department_id ? String(data.department_id) : null,
          name: String(data.name),
          description: String(data.description ?? ""),
          leaderUserId: data.leader_user_id ? String(data.leader_user_id) : null,
          routingMode: (data.routing_mode as TeamRoutingMode) || "manual",
          maxChatsPerAgent: Number(data.max_chats_per_agent ?? 10),
          roundRobinCursor: Number(data.round_robin_cursor ?? 0),
          createdAt: String(data.created_at),
          updatedAt: String(data.updated_at),
        };
      }
      if (error && !isMissingRelationError(error)) {
        if (error.code === "PGRST116") return null;
        throw error;
      }
    }

    const existing = this.teams.get(teamId);
    if (!existing || existing.organizationId !== orgId) return null;
    const updated: StoredTeam = {
      ...existing,
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(patch.description !== undefined ? { description: patch.description.trim() } : {}),
      ...(patch.departmentId !== undefined ? { departmentId: patch.departmentId } : {}),
      ...(patch.leaderUserId !== undefined ? { leaderUserId: patch.leaderUserId } : {}),
      ...(patch.routingMode !== undefined ? { routingMode: patch.routingMode } : {}),
      ...(patch.maxChatsPerAgent !== undefined
        ? { maxChatsPerAgent: Math.max(1, Math.min(200, patch.maxChatsPerAgent)) }
        : {}),
      ...(patch.roundRobinCursor !== undefined
        ? { roundRobinCursor: patch.roundRobinCursor }
        : {}),
      updatedAt: now,
    };
    this.teams.set(teamId, updated);
    if (patch.memberIds !== undefined) {
      const nextMembers = new Set(patch.memberIds);
      if (updated.leaderUserId) nextMembers.add(updated.leaderUserId);
      this.teamMembers.set(
        teamId,
        [...nextMembers].map((userId) => ({
          teamId,
          userId,
          isLeader: userId === updated.leaderUserId,
          joinedAt: now,
        })),
      );
    }
    return updated;
  }

  async deleteTeam(orgId: string, teamId: string): Promise<boolean> {
    this.ensureMemorySeed(orgId);
    if (isSupabaseAdminConfigured()) {
      const { error } = await getSupabaseAdminClient()
        .from("crm_teams")
        .delete()
        .eq("organization_id", orgId)
        .eq("id", teamId);
      if (!error) return true;
      if (!isMissingRelationError(error)) throw error;
    }
    this.teamMembers.delete(teamId);
    return this.teams.delete(teamId);
  }

  async setUserTeams(orgId: string, userId: string, teamIds: string[]): Promise<void> {
    this.ensureMemorySeed(orgId);
    const now = new Date().toISOString();
    const targetSet = new Set(teamIds);

    if (isSupabaseAdminConfigured()) {
      const client = getSupabaseAdminClient();
      const { error } = await client
        .from("crm_team_members")
        .delete()
        .eq("organization_id", orgId)
        .eq("user_id", userId);
      if (!error) {
        if (targetSet.size > 0) {
          await client.from("crm_team_members").insert(
            [...targetSet].map((teamId) => ({
              organization_id: orgId,
              team_id: teamId,
              user_id: userId,
              is_leader: false,
            })),
          );
        }
        return;
      }
      if (!isMissingRelationError(error)) throw error;
    }

    for (const [teamId, members] of this.teamMembers.entries()) {
      const filtered = members.filter((m) => m.userId !== userId);
      if (targetSet.has(teamId)) {
        const team = this.teams.get(teamId);
        filtered.push({
          teamId,
          userId,
          isLeader: team?.leaderUserId === userId,
          joinedAt: now,
        });
      }
      this.teamMembers.set(teamId, filtered);
    }
  }

  // ---- Employee Profiles ----
  async listProfiles(
    orgId: string,
    defaultTimezone = "UTC",
  ): Promise<Map<string, StoredEmployeeProfile>> {
    this.ensureMemorySeed(orgId);
    const result = new Map<string, StoredEmployeeProfile>();
    if (isSupabaseAdminConfigured()) {
      const { data, error } = await getSupabaseAdminClient()
        .from("crm_employee_profiles")
        .select("*")
        .eq("organization_id", orgId);
      if (!error && data) {
        for (const row of data) {
          const userId = String(row.user_id);
          result.set(userId, {
            organizationId: orgId,
            userId,
            employeeCode: String(row.employee_code ?? ""),
            departmentId: row.department_id ? String(row.department_id) : null,
            availability: (row.availability_status as AgentAvailabilityStatus) || "offline",
            maxActiveChats: Number(row.max_active_chats ?? 10),
            workingSchedule:
              (row.working_schedule as EmployeeWorkingSchedule) ||
              defaultWorkingSchedule(defaultTimezone),
            holidays: Array.isArray(row.holidays) ? (row.holidays as EmployeeHoliday[]) : [],
            lastActiveAt: String(row.last_active_at ?? row.updated_at ?? new Date().toISOString()),
            updatedAt: String(row.updated_at ?? new Date().toISOString()),
          });
        }
        return result;
      }
      if (error && !isMissingRelationError(error)) {
        throw error;
      }
    }

    for (const [key, profile] of this.profiles.entries()) {
      if (key.startsWith(`${orgId}:`)) {
        result.set(profile.userId, profile);
      }
    }
    return result;
  }

  async upsertProfile(
    orgId: string,
    userId: string,
    patch: Partial<Omit<StoredEmployeeProfile, "organizationId" | "userId" | "updatedAt">>,
    defaultTimezone = "UTC",
  ): Promise<StoredEmployeeProfile> {
    this.ensureMemorySeed(orgId);
    const existingMap = await this.listProfiles(orgId, defaultTimezone);
    const existing = existingMap.get(userId);
    const now = new Date().toISOString();
    const next: StoredEmployeeProfile = {
      organizationId: orgId,
      userId,
      employeeCode:
        patch.employeeCode ??
        existing?.employeeCode ??
        `EMP-${userId.slice(-4).toUpperCase()}`,
      departmentId:
        patch.departmentId !== undefined
          ? patch.departmentId
          : (existing?.departmentId ?? DEFAULT_DEPT_ID),
      availability: patch.availability ?? existing?.availability ?? "online",
      maxActiveChats: patch.maxActiveChats ?? existing?.maxActiveChats ?? 10,
      workingSchedule:
        patch.workingSchedule ??
        existing?.workingSchedule ??
        defaultWorkingSchedule(defaultTimezone),
      holidays: patch.holidays ?? existing?.holidays ?? [],
      lastActiveAt: patch.lastActiveAt ?? existing?.lastActiveAt ?? now,
      updatedAt: now,
    };

    if (isSupabaseAdminConfigured()) {
      const { error } = await getSupabaseAdminClient()
        .from("crm_employee_profiles")
        .upsert(
          {
            organization_id: orgId,
            user_id: userId,
            employee_code: next.employeeCode,
            department_id: next.departmentId,
            availability_status: next.availability,
            max_active_chats: next.maxActiveChats,
            working_schedule: next.workingSchedule,
            holidays: next.holidays,
            last_active_at: next.lastActiveAt,
            updated_at: now,
          },
          { onConflict: "organization_id,user_id" },
        );
      if (!error) return next;
      if (!isMissingRelationError(error)) throw error;
    }

    this.profiles.set(`${orgId}:${userId}`, next);
    return next;
  }

  // ---- WhatsApp Account Access ----
  async listWhatsAppAccess(orgId: string): Promise<StoredWhatsAppAccess[]> {
    if (isSupabaseAdminConfigured()) {
      const { data, error } = await getSupabaseAdminClient()
        .from("whatsapp_account_access")
        .select("*")
        .eq("organization_id", orgId);
      if (!error && data) {
        return data.map((row) => ({
          organizationId: String(row.organization_id),
          accountId: String(row.account_id),
          userId: String(row.user_id),
          canSend: Boolean(row.can_send),
          canManage: Boolean(row.can_manage),
        }));
      }
      if (error && !isMissingRelationError(error)) throw error;
    }
    const all: StoredWhatsAppAccess[] = [];
    for (const [key, list] of this.waAccess.entries()) {
      if (key.startsWith(`${orgId}:`)) all.push(...list);
    }
    return all;
  }

  async setWhatsAppAccess(
    orgId: string,
    userId: string,
    grants: { accountId: string; canSend: boolean; canManage: boolean }[],
  ): Promise<void> {
    if (isSupabaseAdminConfigured()) {
      const client = getSupabaseAdminClient();
      const { error } = await client
        .from("whatsapp_account_access")
        .delete()
        .eq("organization_id", orgId)
        .eq("user_id", userId);
      if (!error) {
        if (grants.length > 0) {
          await client.from("whatsapp_account_access").insert(
            grants.map((g) => ({
              organization_id: orgId,
              account_id: g.accountId,
              user_id: userId,
              can_send: g.canSend,
              can_manage: g.canManage,
            })),
          );
        }
        return;
      }
      if (!isMissingRelationError(error)) throw error;
    }

    this.waAccess.set(
      `${orgId}:${userId}`,
      grants.map((g) => ({
        organizationId: orgId,
        accountId: g.accountId,
        userId,
        canSend: g.canSend,
        canManage: g.canManage,
      })),
    );
  }

  // ---- Assignment History ----
  async listAssignmentHistory(
    orgId: string,
    limit = 50,
  ): Promise<ConversationAssignmentHistoryItem[]> {
    if (isSupabaseAdminConfigured()) {
      const { data, error } = await getSupabaseAdminClient()
        .from("crm_conversation_assignments")
        .select("*")
        .eq("organization_id", orgId)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (!error && data) {
        return data.map((row) => ({
          id: String(row.id),
          conversationId: String(row.conversation_id),
          contactName: "",
          fromUserId: row.from_user_id ? String(row.from_user_id) : null,
          fromUserName: null,
          toUserId: row.to_user_id ? String(row.to_user_id) : null,
          toUserName: null,
          toTeamId: row.to_team_id ? String(row.to_team_id) : null,
          toTeamName: null,
          assignedBy: row.assigned_by ? String(row.assigned_by) : null,
          assignedByName: null,
          mode: (row.mode as ConversationAssignmentHistoryItem["mode"]) || "manual",
          reason: String(row.reason ?? ""),
          createdAt: String(row.created_at),
        }));
      }
      if (error && !isMissingRelationError(error)) throw error;
    }
    return this.assignmentHistory.slice(0, limit);
  }

  async recordAssignment(
    orgId: string,
    entry: Omit<ConversationAssignmentHistoryItem, "id" | "createdAt">,
  ): Promise<ConversationAssignmentHistoryItem> {
    const item: ConversationAssignmentHistoryItem = {
      ...entry,
      id: randomUUID(),
      createdAt: new Date().toISOString(),
    };
    if (isSupabaseAdminConfigured()) {
      const { error } = await getSupabaseAdminClient()
        .from("crm_conversation_assignments")
        .insert({
          id: item.id,
          organization_id: orgId,
          conversation_id: item.conversationId,
          from_user_id: item.fromUserId,
          to_user_id: item.toUserId,
          to_team_id: item.toTeamId,
          assigned_by: item.assignedBy,
          mode: item.mode,
          reason: item.reason,
        });
      if (!error) return item;
      if (!isMissingRelationError(error)) throw error;
    }
    this.assignmentHistory.unshift(item);
    if (this.assignmentHistory.length > 200) {
      this.assignmentHistory.length = 200;
    }
    return item;
  }
}

export const teamRepository = new TeamRepository();
