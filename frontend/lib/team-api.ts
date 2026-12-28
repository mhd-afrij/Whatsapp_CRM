import type {
  AgentAvailabilityStatus,
  AgentPerformanceMetric,
  ConversationAssignmentHistoryItem,
  CrmAuditLog,
  CrmConversation,
  EmployeeHoliday,
  EmployeeWorkingSchedule,
  TeamDashboardSummary,
  TeamDepartment,
  TeamEmployeeRecord,
  TeamPerformanceMetric,
  TeamRoutingMode,
  TeamSummary,
} from "@whatsapp-crm/shared";
import { apiRequest, getStoredToken } from "@/lib/api";

export interface TeamOverviewPayload {
  summary: TeamDashboardSummary;
  employees: TeamEmployeeRecord[];
  teams: TeamSummary[];
  departments: TeamDepartment[];
}

export interface EmployeeProfilePayload {
  employee: TeamEmployeeRecord;
  assignedConversations: CrmConversation[];
  activityHistory: CrmAuditLog[];
  performance: AgentPerformanceMetric | null;
}

export interface TeamAnalyticsPayload {
  range: string;
  agents: AgentPerformanceMetric[];
  teams: TeamPerformanceMetric[];
}

export const teamApi = {
  getOverview: async (): Promise<TeamOverviewPayload> => {
    const res = await apiRequest<{ data: TeamOverviewPayload }>("/api/v1/team/overview");
    return res.data;
  },

  getEmployeeProfile: async (userId: string): Promise<EmployeeProfilePayload> => {
    const res = await apiRequest<{ data: EmployeeProfilePayload }>(
      `/api/v1/team/employees/${userId}`,
    );
    return res.data;
  },

  updateEmployeeProfile: async (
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
  ): Promise<TeamEmployeeRecord> => {
    const res = await apiRequest<{ data: TeamEmployeeRecord }>(
      `/api/v1/team/employees/${userId}`,
      {
        method: "PATCH",
        body: JSON.stringify(patch),
      },
    );
    return res.data;
  },

  updateMyAvailability: async (
    availability: AgentAvailabilityStatus,
  ): Promise<TeamEmployeeRecord> => {
    const res = await apiRequest<{ data: TeamEmployeeRecord }>(
      "/api/v1/team/me/availability",
      {
        method: "PATCH",
        body: JSON.stringify({ availability }),
      },
    );
    return res.data;
  },

  bulkAction: async (input: {
    userIds: string[];
    action: "activate" | "suspend" | "assign_team" | "change_role" | "reset_password";
    teamId?: string;
    roleId?: string;
  }): Promise<{ updated: number; skipped: number }> => {
    const res = await apiRequest<{ data: { updated: number; skipped: number } }>(
      "/api/v1/team/employees/bulk",
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    );
    return res.data;
  },

  createDepartment: async (input: {
    name: string;
    description?: string;
  }): Promise<TeamDepartment> => {
    const res = await apiRequest<{ data: TeamDepartment }>("/api/v1/team/departments", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return res.data;
  },

  deleteDepartment: async (id: string): Promise<void> => {
    await apiRequest(`/api/v1/team/departments/${id}`, { method: "DELETE" });
  },

  createTeam: async (input: {
    name: string;
    description?: string;
    departmentId?: string | null;
    leaderUserId?: string | null;
    routingMode?: TeamRoutingMode;
    maxChatsPerAgent?: number;
    memberIds?: string[];
  }): Promise<TeamSummary> => {
    const res = await apiRequest<{ data: TeamSummary }>("/api/v1/team/teams", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return res.data;
  },

  updateTeam: async (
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
  ): Promise<TeamSummary> => {
    const res = await apiRequest<{ data: TeamSummary }>(`/api/v1/team/teams/${teamId}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
    return res.data;
  },

  deleteTeam: async (teamId: string, transferToTeamId?: string): Promise<void> => {
    const qs = transferToTeamId
      ? `?transferToTeamId=${encodeURIComponent(transferToTeamId)}`
      : "";
    await apiRequest(`/api/v1/team/teams/${teamId}${qs}`, { method: "DELETE" });
  },

  assignConversation: async (input: {
    conversationId: string;
    mode: "manual" | "auto" | "round_robin" | "transfer";
    targetUserId?: string;
    targetTeamId?: string;
    accountId?: string;
    reason?: string;
  }): Promise<{
    conversationId: string;
    assignedTo: string;
    assignedUserId: string;
    assignedTeamId: string | null;
    history: ConversationAssignmentHistoryItem;
  }> => {
    const res = await apiRequest<{
      data: {
        conversationId: string;
        assignedTo: string;
        assignedUserId: string;
        assignedTeamId: string | null;
        history: ConversationAssignmentHistoryItem;
      };
    }>("/api/v1/team/assignments", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return res.data;
  },

  listAssignmentHistory: async (): Promise<ConversationAssignmentHistoryItem[]> => {
    const res = await apiRequest<{ data: ConversationAssignmentHistoryItem[] }>(
      "/api/v1/team/assignments/history",
    );
    return res.data ?? [];
  },

  getAnalytics: async (range = "30d"): Promise<TeamAnalyticsPayload> => {
    const res = await apiRequest<{ data: TeamAnalyticsPayload }>(
      `/api/v1/team/analytics?range=${encodeURIComponent(range)}`,
    );
    return res.data;
  },

  listConversations: async (): Promise<CrmConversation[]> => {
    const res = await apiRequest<{ items?: CrmConversation[]; data?: CrmConversation[] }>(
      "/api/v1/team/conversations",
    );
    return res.items ?? res.data ?? [];
  },

  downloadCsvExport: async (): Promise<void> => {
    const token = getStoredToken();
    const base =
      process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") || "http://localhost:4000";
    const res = await fetch(`${base}/api/v1/team/export`, {
      credentials: "include",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new Error("You are not authorized to export team data");
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "team-directory.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
