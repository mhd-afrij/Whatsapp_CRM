import type {
  AgentAvailabilityStatus,
  AgentPerformanceMetric,
  ConversationAssignmentHistoryItem,
  EmployeeHoliday,
  EmployeeWorkingSchedule,
  TeamDashboardSummary,
  TeamDepartment,
  TeamEmployeeRecord,
  TeamPerformanceMetric,
  TeamRoutingMode,
  TeamSummary,
} from "@whatsapp-crm/shared";
import { repositories } from "../../data";
import { crmRepository } from "../../db/crm.repository";
import { emitToOrg, emitToUser } from "../../realtime/socket";
import { AppError } from "../auth/errors";
import {
  adminInitiatePasswordReset,
  setUserStatus,
  updateUser,
} from "../users/users.service";
import { settingsService } from "../settings/settings.service";
import { whatsappRepository } from "../whatsapp/whatsapp.repository";
import {
  defaultWorkingSchedule,
  teamRepository,
  type StoredEmployeeProfile,
} from "./team.repository";

function csvEscape(value: string | number | null | undefined): string {
  const raw = value == null ? "" : String(value);
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function defaultAvailabilityForUser(status: "active" | "suspended", roleSlug: string): AgentAvailabilityStatus {
  if (status === "suspended") return "offline";
  return roleSlug === "viewer" ? "offline" : "online";
}

export class TeamService {
  async getOrgTimezone(orgId: string): Promise<string> {
    try {
      const settings = await settingsService.getSettings(orgId);
      return settings.timezone || "UTC";
    } catch {
      return "UTC";
    }
  }

  async listEmployees(orgId: string): Promise<TeamEmployeeRecord[]> {
    const tz = await this.getOrgTimezone(orgId);
    const [users, roles, departments, teamData, profiles, conversations, tasks, waAccounts, waAccess] =
      await Promise.all([
        repositories.users.list(),
        repositories.roles.list(),
        teamRepository.listDepartments(orgId),
        teamRepository.listTeams(orgId),
        teamRepository.listProfiles(orgId, tz),
        crmRepository.listConversations(),
        crmRepository.listTasks(),
        whatsappRepository.listAccounts(orgId).catch(() => []),
        teamRepository.listWhatsAppAccess(orgId),
      ]);

    const roleMap = new Map(roles.map((r) => [r.id, r]));
    const deptMap = new Map(departments.map((d) => [d.id, d]));
    const teamMap = new Map(teamData.teams.map((t) => [t.id, t]));

    const memberTeamsByUser = new Map<
      string,
      { id: string; name: string; isLeader: boolean }[]
    >();
    for (const m of teamData.members) {
      const team = teamMap.get(m.teamId);
      if (!team) continue;
      const list = memberTeamsByUser.get(m.userId) ?? [];
      list.push({ id: team.id, name: team.name, isLeader: m.isLeader });
      memberTeamsByUser.set(m.userId, list);
    }

    const accessByUser = new Map<string, Map<string, { canSend: boolean; canManage: boolean }>>();
    for (const grant of waAccess) {
      const map = accessByUser.get(grant.userId) ?? new Map();
      map.set(grant.accountId, { canSend: grant.canSend, canManage: grant.canManage });
      accessByUser.set(grant.userId, map);
    }

    return users.map((u, idx) => {
      const role = roleMap.get(u.roleId) ?? {
        id: u.roleId,
        name: "Agent",
        slug: "agent",
        isSystem: true,
        permissions: [],
        createdAt: u.createdAt,
      };
      const profile: StoredEmployeeProfile | undefined = profiles.get(u.id);
      const deptId = profile?.departmentId ?? departments[0]?.id ?? null;
      const deptName = deptId ? (deptMap.get(deptId)?.name ?? null) : null;
      const userTeams = memberTeamsByUser.get(u.id) ?? [];

      const userConvs = conversations.filter(
        (c) => c.assignedTo.toLowerCase() === u.name.toLowerCase(),
      );
      const activeConversations = userConvs.filter(
        (c) => c.inboxStatus !== "Closed",
      ).length;
      const pendingConversations = userConvs.filter(
        (c) => c.inboxStatus === "Pending",
      ).length;
      const unreadMessages = userConvs.reduce((s, c) => s + (c.unread || 0), 0);

      const userTasks = tasks.filter(
        (t) => t.agent.toLowerCase() === u.name.toLowerCase(),
      );
      const assignedTasks = userTasks.filter((t) => !t.completed).length;
      const completedTasks = userTasks.filter((t) => t.completed).length;

      const userGrants = accessByUser.get(u.id);
      const isAdminLike =
        role.slug === "owner" || role.slug === "administrator";
      const whatsappAccess = waAccounts.map((acc) => {
        const explicit = userGrants?.get(acc.id);
        return {
          accountId: acc.id,
          accountLabel: acc.name || acc.phoneNumber || "WhatsApp Line",
          phoneNumber: acc.phoneNumber,
          status: acc.status,
          canSend: explicit ? explicit.canSend : isAdminLike || acc.isDefault,
          canManage: explicit ? explicit.canManage : isAdminLike || acc.userId === u.id,
        };
      });

      return {
        id: u.id,
        email: u.email,
        name: u.name,
        employeeCode:
          profile?.employeeCode ||
          `EMP-${String(idx + 101).padStart(4, "0")}`,
        status: u.status,
        role: {
          id: role.id,
          name: role.name,
          slug: role.slug,
          permissions: role.permissions,
        },
        departmentId: deptId,
        departmentName: deptName,
        teams: userTeams,
        availability:
          profile?.availability ?? defaultAvailabilityForUser(u.status, role.slug),
        maxActiveChats: profile?.maxActiveChats ?? 10,
        activeConversations,
        pendingConversations,
        unreadMessages,
        assignedTasks,
        completedTasks,
        whatsappAccess,
        workingSchedule: profile?.workingSchedule ?? defaultWorkingSchedule(tz),
        holidays: profile?.holidays ?? [],
        lastActiveAt: profile?.lastActiveAt ?? u.updatedAt.toISOString(),
        createdAt: u.createdAt.toISOString(),
      };
    });
  }

  async getDashboardSummary(orgId: string): Promise<TeamDashboardSummary> {
    const [employees, invitations, conversations, tz] = await Promise.all([
      this.listEmployees(orgId),
      repositories.invitations.listPending(new Date()),
      crmRepository.listConversations(),
      this.getOrgTimezone(orgId),
    ]);

    const activeMembers = employees.filter((e) => e.status === "active").length;
    const onlineAgents = employees.filter(
      (e) => e.status === "active" && e.availability === "online",
    ).length;
    const offlineAgents = employees.filter(
      (e) => e.status !== "active" || e.availability === "offline",
    ).length;
    const activeConversations = conversations.filter(
      (c) => c.inboxStatus !== "Closed",
    ).length;

    return {
      totalEmployees: employees.length,
      activeMembers,
      onlineAgents,
      offlineAgents,
      activeConversations,
      pendingInvitations: invitations.length,
      organizationTimezone: tz,
    };
  }

  async getEmployeeProfile(orgId: string, userId: string) {
    const employees = await this.listEmployees(orgId);
    const employee = employees.find((e) => e.id === userId);
    if (!employee) {
      throw new AppError(404, "user_not_found", "Employee not found");
    }

    const [conversations, auditLogs, metrics] = await Promise.all([
      crmRepository.listConversations(),
      crmRepository.listAuditLogs(),
      this.getPerformanceAnalytics(orgId, "30d"),
    ]);

    const assignedConversations = conversations.filter(
      (c) => c.assignedTo.toLowerCase() === employee.name.toLowerCase(),
    );
    const activityHistory = auditLogs
      .filter(
        (log) =>
          log.title.toLowerCase().includes(employee.name.toLowerCase()) ||
          log.title.toLowerCase().includes(employee.email.toLowerCase()) ||
          log.meta.toLowerCase().includes(employee.id.toLowerCase()),
      )
      .slice(0, 25);
    const performance =
      metrics.agents.find((a) => a.userId === userId) ?? null;

    return {
      employee,
      assignedConversations,
      activityHistory,
      performance,
    };
  }

  async updateEmployeeProfile(
    actorId: string,
    orgId: string,
    userId: string,
    patch: {
      name?: string;
      employeeCode?: string;
      departmentId?: string | null;
      availability?: AgentAvailabilityStatus;
      maxActiveChats?: number;
      workingSchedule?: EmployeeWorkingSchedule;
      holidays?: EmployeeHoliday[];
      teamIds?: string[];
      whatsappAccess?: { accountId: string; canSend: boolean; canManage: boolean }[];
    },
  ): Promise<TeamEmployeeRecord> {
    const target = await repositories.users.findById(userId);
    if (!target) {
      throw new AppError(404, "user_not_found", "Employee not found");
    }
    const tz = await this.getOrgTimezone(orgId);

    if (patch.name !== undefined && patch.name.trim()) {
      await updateUser(actorId, [], userId, { name: patch.name.trim() });
    }

    if (
      patch.employeeCode !== undefined ||
      patch.departmentId !== undefined ||
      patch.availability !== undefined ||
      patch.maxActiveChats !== undefined ||
      patch.workingSchedule !== undefined ||
      patch.holidays !== undefined
    ) {
      await teamRepository.upsertProfile(
        orgId,
        userId,
        {
          ...(patch.employeeCode !== undefined ? { employeeCode: patch.employeeCode.trim() } : {}),
          ...(patch.departmentId !== undefined ? { departmentId: patch.departmentId } : {}),
          ...(patch.availability !== undefined ? { availability: patch.availability } : {}),
          ...(patch.maxActiveChats !== undefined
            ? { maxActiveChats: Math.max(1, Math.min(200, patch.maxActiveChats)) }
            : {}),
          ...(patch.workingSchedule !== undefined ? { workingSchedule: patch.workingSchedule } : {}),
          ...(patch.holidays !== undefined ? { holidays: patch.holidays } : {}),
          lastActiveAt: new Date().toISOString(),
        },
        tz,
      );
    }

    if (patch.teamIds !== undefined) {
      await teamRepository.setUserTeams(orgId, userId, patch.teamIds);
    }

    if (patch.whatsappAccess !== undefined) {
      await teamRepository.setWhatsAppAccess(orgId, userId, patch.whatsappAccess);
      await crmRepository.addAuditLog(
        "WA",
        `Updated WhatsApp account access for ${target.name}`,
        `Actor ${actorId}`,
        "WhatsApp Access",
      );
    }

    if (patch.availability !== undefined) {
      emitToOrg(orgId, "team:availability:updated", {
        userId,
        availability: patch.availability,
        updatedAt: new Date().toISOString(),
      });
    }

    if (patch.teamIds !== undefined) {
      await crmRepository.addAuditLog(
        "TM",
        `Updated team memberships for ${target.name}`,
        `Actor ${actorId}`,
        "Team Transfer",
      );
      emitToOrg(orgId, "team:workload:updated", { userId });
    }

    const employees = await this.listEmployees(orgId);
    const updated = employees.find((e) => e.id === userId);
    if (!updated) {
      throw new AppError(404, "user_not_found", "Employee not found");
    }
    return updated;
  }

  async bulkAction(
    actorId: string,
    actorPermissions: string[],
    orgId: string,
    input: {
      userIds: string[];
      action: "activate" | "suspend" | "assign_team" | "change_role" | "reset_password";
      teamId?: string;
      roleId?: string;
    },
  ): Promise<{ updated: number; skipped: number }> {
    const uniqueIds = [...new Set(input.userIds)].filter(Boolean);
    if (uniqueIds.length === 0) {
      throw new AppError(400, "bad_request", "Select at least one employee");
    }

    if (input.action === "activate" || input.action === "suspend") {
      if (!actorPermissions.includes("users.suspend")) {
        throw new AppError(403, "forbidden", "Missing users.suspend permission");
      }
    } else if (input.action === "assign_team") {
      if (!actorPermissions.includes("teams.manage")) {
        throw new AppError(403, "forbidden", "Missing teams.manage permission");
      }
      if (!input.teamId) {
        throw new AppError(400, "bad_request", "teamId is required");
      }
    } else if (input.action === "change_role" || input.action === "reset_password") {
      if (!actorPermissions.includes("users.update")) {
        throw new AppError(403, "forbidden", "Missing users.update permission");
      }
      if (input.action === "change_role" && !input.roleId) {
        throw new AppError(400, "bad_request", "roleId is required");
      }
    }

    let updated = 0;
    let skipped = 0;
    const teamData =
      input.action === "assign_team" ? await teamRepository.listTeams(orgId) : null;

    for (const userId of uniqueIds) {
      try {
        if (input.action === "activate") {
          await setUserStatus(actorId, userId, "active");
        } else if (input.action === "suspend") {
          await setUserStatus(actorId, userId, "suspended");
        } else if (input.action === "change_role" && input.roleId) {
          await updateUser(actorId, actorPermissions, userId, { roleId: input.roleId });
        } else if (input.action === "reset_password") {
          await adminInitiatePasswordReset(actorId, userId);
        } else if (input.action === "assign_team" && input.teamId && teamData) {
          const currentTeamIds = teamData.members
            .filter((m) => m.userId === userId)
            .map((m) => m.teamId);
          await teamRepository.setUserTeams(orgId, userId, [
            ...new Set([...currentTeamIds, input.teamId]),
          ]);
        }
        updated += 1;
      } catch {
        skipped += 1;
      }
    }

    emitToOrg(orgId, "team:workload:updated", { action: input.action, updated });
    return { updated, skipped };
  }

  // ---- Departments & Teams ----
  async listDepartments(orgId: string): Promise<TeamDepartment[]> {
    return teamRepository.listDepartments(orgId);
  }

  async createDepartment(
    actorId: string,
    orgId: string,
    input: { name: string; description?: string },
  ): Promise<TeamDepartment> {
    if (!input.name.trim()) {
      throw new AppError(400, "bad_request", "Department name is required");
    }
    const dept = await teamRepository.createDepartment(orgId, input);
    await crmRepository.addAuditLog(
      "DP",
      `Created department ${dept.name}`,
      `Actor ${actorId}`,
      "Department",
    );
    return dept;
  }

  async deleteDepartment(orgId: string, departmentId: string): Promise<void> {
    const { teams } = await teamRepository.listTeams(orgId);
    const attached = teams.filter((t) => t.departmentId === departmentId);
    if (attached.length > 0) {
      throw new AppError(
        409,
        "department_in_use",
        `Reassign or remove ${attached.length} team(s) before deleting this department`,
      );
    }
    const ok = await teamRepository.deleteDepartment(orgId, departmentId);
    if (!ok) {
      throw new AppError(404, "department_not_found", "Department not found");
    }
  }

  async listTeams(orgId: string): Promise<TeamSummary[]> {
    const [departments, teamData, users, conversations] = await Promise.all([
      teamRepository.listDepartments(orgId),
      teamRepository.listTeams(orgId),
      repositories.users.list(),
      crmRepository.listConversations(),
    ]);
    const deptMap = new Map(departments.map((d) => [d.id, d.name]));
    const userMap = new Map(users.map((u) => [u.id, u.name]));

    return teamData.teams.map((team) => {
      const members = teamData.members.filter((m) => m.teamId === team.id);
      const memberNames = new Set(
        members
          .map((m) => userMap.get(m.userId)?.toLowerCase())
          .filter(Boolean) as string[],
      );
      const teamConvs = conversations.filter((c) =>
        memberNames.has(c.assignedTo.toLowerCase()),
      );
      return {
        id: team.id,
        organizationId: team.organizationId,
        departmentId: team.departmentId,
        departmentName: team.departmentId ? (deptMap.get(team.departmentId) ?? null) : null,
        name: team.name,
        description: team.description,
        leaderUserId: team.leaderUserId,
        leaderName: team.leaderUserId ? (userMap.get(team.leaderUserId) ?? null) : null,
        routingMode: team.routingMode,
        maxChatsPerAgent: team.maxChatsPerAgent,
        memberIds: members.map((m) => m.userId),
        memberCount: members.length,
        activeConversations: teamConvs.filter((c) => c.inboxStatus !== "Closed").length,
        resolvedConversations: teamConvs.filter((c) => c.inboxStatus === "Closed").length,
        createdAt: team.createdAt,
        updatedAt: team.updatedAt,
      };
    });
  }

  async createTeam(
    actorId: string,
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
  ): Promise<TeamSummary> {
    if (!input.name.trim()) {
      throw new AppError(400, "bad_request", "Team name is required");
    }
    const created = await teamRepository.createTeam(orgId, input);
    await crmRepository.addAuditLog(
      "TM",
      `Created team ${created.name}`,
      `Actor ${actorId}`,
      "Team",
    );
    const list = await this.listTeams(orgId);
    return list.find((t) => t.id === created.id)!;
  }

  async updateTeam(
    actorId: string,
    orgId: string,
    teamId: string,
    patch: {
      name?: string;
      description?: string;
      departmentId?: string | null;
      leaderUserId?: string | null;
      routingMode?: TeamRoutingMode;
      maxChatsPerAgent?: number;
      memberIds?: string[];
    },
  ): Promise<TeamSummary> {
    const updated = await teamRepository.updateTeam(orgId, teamId, patch);
    if (!updated) {
      throw new AppError(404, "team_not_found", "Team not found");
    }
    await crmRepository.addAuditLog(
      "TM",
      `Updated team ${updated.name}`,
      `Actor ${actorId}`,
      "Team",
    );
    const list = await this.listTeams(orgId);
    return list.find((t) => t.id === teamId)!;
  }

  async deleteTeam(
    actorId: string,
    orgId: string,
    teamId: string,
    transferToTeamId?: string,
  ): Promise<void> {
    const teams = await this.listTeams(orgId);
    const target = teams.find((t) => t.id === teamId);
    if (!target) {
      throw new AppError(404, "team_not_found", "Team not found");
    }

    if (target.memberCount > 0) {
      if (!transferToTeamId || transferToTeamId === teamId) {
        throw new AppError(
          409,
          "team_has_members",
          `Team "${target.name}" has ${target.memberCount} member(s). Select a destination team to transfer them before deleting.`,
        );
      }
      const destination = teams.find((t) => t.id === transferToTeamId);
      if (!destination) {
        throw new AppError(404, "destination_team_not_found", "Destination team not found");
      }
      const mergedMembers = [...new Set([...destination.memberIds, ...target.memberIds])];
      await teamRepository.updateTeam(orgId, transferToTeamId, {
        memberIds: mergedMembers,
      });
    }

    await teamRepository.deleteTeam(orgId, teamId);
    await crmRepository.addAuditLog(
      "TM",
      `Deleted team ${target.name}`,
      transferToTeamId
        ? `Transferred members to ${transferToTeamId} by ${actorId}`
        : `Actor ${actorId}`,
      "Team",
    );
  }

  // ---- Concurrency-safe WhatsApp Agent Assignment ----
  async assignConversation(
    actorId: string,
    orgId: string,
    input: {
      conversationId: string;
      mode: "manual" | "auto" | "round_robin" | "transfer";
      targetUserId?: string;
      targetTeamId?: string;
      accountId?: string;
      reason?: string;
    },
  ): Promise<{
    conversationId: string;
    assignedTo: string;
    assignedUserId: string;
    assignedTeamId: string | null;
    history: ConversationAssignmentHistoryItem;
  }> {
    return teamRepository.withLock(`assign:${orgId}`, async () => {
      const [employees, teams, conversations] = await Promise.all([
        this.listEmployees(orgId),
        this.listTeams(orgId),
        crmRepository.listConversations(),
      ]);

      const conversation = conversations.find((c) => c.id === input.conversationId);
      if (!conversation) {
        throw new AppError(404, "conversation_not_found", "Conversation not found");
      }

      const previousUser = employees.find(
        (e) => e.name.toLowerCase() === conversation.assignedTo.toLowerCase(),
      );

      let candidatePool = employees.filter((e) => e.status === "active" && e.role.slug !== "viewer");
      let chosenTeamId: string | null = input.targetTeamId ?? null;
      let targetTeam = chosenTeamId ? teams.find((t) => t.id === chosenTeamId) : undefined;

      if (chosenTeamId && !targetTeam) {
        throw new AppError(404, "team_not_found", "Team not found");
      }
      if (targetTeam) {
        const teamMemberSet = new Set(targetTeam.memberIds);
        candidatePool = candidatePool.filter((e) => teamMemberSet.has(e.id));
      }

      if (input.accountId) {
        candidatePool = candidatePool.filter((e) =>
          e.whatsappAccess.some(
            (acc) => acc.accountId === input.accountId && acc.canSend,
          ),
        );
      }

      let selectedAgent: TeamEmployeeRecord | undefined;

      if (input.mode === "manual" || input.mode === "transfer") {
        if (!input.targetUserId) {
          throw new AppError(400, "bad_request", "targetUserId is required for manual/transfer assignment");
        }
        selectedAgent = employees.find((e) => e.id === input.targetUserId);
        if (!selectedAgent || selectedAgent.status !== "active") {
          throw new AppError(400, "agent_unavailable", "Selected agent is not active");
        }
        if (
          input.accountId &&
          !selectedAgent.whatsappAccess.some(
            (acc) => acc.accountId === input.accountId && acc.canSend,
          )
        ) {
          throw new AppError(
            403,
            "whatsapp_access_denied",
            `${selectedAgent.name} does not have access to this WhatsApp line`,
          );
        }
        if (selectedAgent.activeConversations >= selectedAgent.maxActiveChats) {
          throw new AppError(
            409,
            "agent_at_capacity",
            `${selectedAgent.name} has reached the max active chat limit (${selectedAgent.maxActiveChats})`,
          );
        }
      } else {
        // auto or round_robin: require online/away availability and below max capacity
        const eligible = candidatePool.filter(
          (e) =>
            (e.availability === "online" || e.availability === "away") &&
            e.activeConversations < e.maxActiveChats,
        );
        if (eligible.length === 0) {
          throw new AppError(
            409,
            "no_available_agents",
            "No online agents with available chat capacity match this routing rule",
          );
        }

        if (input.mode === "round_robin" && targetTeam) {
          const teamData = await teamRepository.listTeams(orgId);
          const storedTeam = teamData.teams.find((t) => t.id === targetTeam!.id);
          const cursor = storedTeam?.roundRobinCursor ?? 0;
          selectedAgent = eligible[cursor % eligible.length]!;
          await teamRepository.updateTeam(orgId, targetTeam.id, {
            roundRobinCursor: (cursor + 1) % eligible.length,
          });
        } else {
          // Least-loaded selection
          selectedAgent = [...eligible].sort(
            (a, b) => a.activeConversations - b.activeConversations,
          )[0];
        }
      }

      if (!selectedAgent) {
        throw new AppError(409, "no_available_agents", "Unable to select an eligible agent");
      }

      await crmRepository.claimConversation(conversation.id, selectedAgent.name);

      if (!chosenTeamId && selectedAgent.teams.length > 0) {
        chosenTeamId = selectedAgent.teams[0]!.id;
        targetTeam = teams.find((t) => t.id === chosenTeamId);
      }

      const actor = employees.find((e) => e.id === actorId);
      const history = await teamRepository.recordAssignment(orgId, {
        conversationId: conversation.id,
        contactName: conversation.name,
        fromUserId: previousUser?.id ?? null,
        fromUserName: previousUser?.name ?? (conversation.assignedTo !== "Unassigned" ? conversation.assignedTo : null),
        toUserId: selectedAgent.id,
        toUserName: selectedAgent.name,
        toTeamId: chosenTeamId,
        toTeamName: targetTeam?.name ?? null,
        assignedBy: actorId,
        assignedByName: actor?.name ?? "System",
        mode: input.mode,
        reason: input.reason?.trim() || `${input.mode} assignment`,
      });

      await crmRepository.addAuditLog(
        selectedAgent.name.slice(0, 2).toUpperCase(),
        `Assigned conversation "${conversation.name}" to ${selectedAgent.name}`,
        `Mode: ${input.mode} • By ${actor?.name ?? actorId}`,
        "Assignment",
      );

      emitToOrg(orgId, "team:assignment:updated", history);
      emitToUser(selectedAgent.id, "team:assignment:notification", history);
      emitToOrg(orgId, "team:workload:updated", { userId: selectedAgent.id });

      return {
        conversationId: conversation.id,
        assignedTo: selectedAgent.name,
        assignedUserId: selectedAgent.id,
        assignedTeamId: chosenTeamId,
        history,
      };
    });
  }

  async listAssignmentHistory(orgId: string): Promise<ConversationAssignmentHistoryItem[]> {
    const [history, employees, teams, conversations] = await Promise.all([
      teamRepository.listAssignmentHistory(orgId),
      this.listEmployees(orgId),
      this.listTeams(orgId),
      crmRepository.listConversations(),
    ]);
    const empMap = new Map(employees.map((e) => [e.id, e.name]));
    const teamMap = new Map(teams.map((t) => [t.id, t.name]));
    const convMap = new Map(conversations.map((c) => [c.id, c.name]));

    return history.map((item) => ({
      ...item,
      contactName: item.contactName || convMap.get(item.conversationId) || "Conversation",
      fromUserName: item.fromUserName ?? (item.fromUserId ? empMap.get(item.fromUserId) ?? null : null),
      toUserName: item.toUserName ?? (item.toUserId ? empMap.get(item.toUserId) ?? null : null),
      toTeamName: item.toTeamName ?? (item.toTeamId ? teamMap.get(item.toTeamId) ?? null : null),
      assignedByName: item.assignedByName ?? (item.assignedBy ? empMap.get(item.assignedBy) ?? null : null),
    }));
  }

  // ---- Performance Analytics ----
  async getPerformanceAnalytics(
    orgId: string,
    range = "30d",
  ): Promise<{
    range: string;
    agents: AgentPerformanceMetric[];
    teams: TeamPerformanceMetric[];
  }> {
    const [employees, teams, conversations, tasks] = await Promise.all([
      this.listEmployees(orgId),
      this.listTeams(orgId),
      crmRepository.listConversations(),
      crmRepository.listTasks(),
    ]);

    const agents: AgentPerformanceMetric[] = employees.map((emp) => {
      const empConvs = conversations.filter(
        (c) => c.assignedTo.toLowerCase() === emp.name.toLowerCase(),
      );
      const assigned = empConvs.length;
      const resolved = empConvs.filter((c) => c.inboxStatus === "Closed").length;
      const unanswered = empConvs.filter(
        (c) => c.inboxStatus !== "Closed" && c.unread > 0,
      ).length;
      const empTasksCompleted = tasks.filter(
        (t) => t.agent.toLowerCase() === emp.name.toLowerCase() && t.completed,
      ).length;

      return {
        userId: emp.id,
        name: emp.name,
        roleName: emp.role.name,
        teamNames: emp.teams.map((t) => t.name),
        availability: emp.availability,
        conversationsAssigned: assigned,
        conversationsResolved: resolved,
        unansweredConversations: unanswered,
        activeWorkload: emp.activeConversations,
        maxActiveChats: emp.maxActiveChats,
        tasksCompleted: empTasksCompleted,
        // Real response/resolution timestamps & CSAT surveys are not yet stored per conversation;
        // return null so UI distinguishes unavailable metrics from 0.
        firstResponseTimeSec: null,
        avgResolutionTimeSec: null,
        csatScore: null,
      };
    });

    const teamMetrics: TeamPerformanceMetric[] = teams.map((team) => {
      const memberSet = new Set(team.memberIds);
      const memberMetrics = agents.filter((a) => memberSet.has(a.userId));
      return {
        teamId: team.id,
        teamName: team.name,
        memberCount: team.memberCount,
        conversationsAssigned: memberMetrics.reduce((s, m) => s + m.conversationsAssigned, 0),
        conversationsResolved: memberMetrics.reduce((s, m) => s + m.conversationsResolved, 0),
        unansweredConversations: memberMetrics.reduce((s, m) => s + m.unansweredConversations, 0),
        tasksCompleted: memberMetrics.reduce((s, m) => s + m.tasksCompleted, 0),
        firstResponseTimeSec: null,
        avgResolutionTimeSec: null,
      };
    });

    return { range, agents, teams: teamMetrics };
  }

  async exportTeamCsv(orgId: string): Promise<string> {
    const employees = await this.listEmployees(orgId);
    const headers = [
      "Employee ID",
      "Full Name",
      "Email",
      "Role",
      "Status",
      "Availability",
      "Department",
      "Teams",
      "Active Chats",
      "Max Chats",
      "Pending Chats",
      "Assigned Tasks",
      "Last Active",
    ];
    const rows = employees.map((e) => [
      csvEscape(e.employeeCode),
      csvEscape(e.name),
      csvEscape(e.email),
      csvEscape(e.role.name),
      csvEscape(e.status),
      csvEscape(e.availability),
      csvEscape(e.departmentName ?? ""),
      csvEscape(e.teams.map((t) => t.name).join("; ")),
      csvEscape(e.activeConversations),
      csvEscape(e.maxActiveChats),
      csvEscape(e.pendingConversations),
      csvEscape(e.assignedTasks),
      csvEscape(e.lastActiveAt),
    ]);
    return [headers.map((h) => csvEscape(h)).join(","), ...rows.map((r) => r.join(","))].join("\n");
  }
}

export const teamService = new TeamService();
