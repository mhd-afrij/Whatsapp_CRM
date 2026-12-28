"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  AgentAvailabilityStatus,
  TeamDashboardSummary,
  TeamDepartment,
  TeamEmployeeRecord,
  TeamSummary,
} from "@whatsapp-crm/shared";
import {
  Activity,
  BarChart3,
  Building2,
  Download,
  KeyRound,
  Lock,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCw,
  Search,
  Shield,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  Workflow,
  X,
} from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { PermissionsMatrixSection } from "@/components/settings/PermissionsMatrixSection";
import { StatusBadge } from "@/components/shared/CrmPrimitives";
import { EmployeeProfileDrawer } from "@/components/team/EmployeeProfileDrawer";
import { PerformanceShiftsTab } from "@/components/team/PerformanceShiftsTab";
import { RoutingWhatsAppTab } from "@/components/team/RoutingWhatsAppTab";
import { TeamsDepartmentsTab } from "@/components/team/TeamsDepartmentsTab";
import { apiRequest } from "@/lib/api";
import { settingsApi, type PendingInvite, type RoleItem } from "@/lib/settings-api";
import { getWhatsAppSocket } from "@/lib/socket";
import { teamApi } from "@/lib/team-api";
import { cn } from "@/lib/utils";

type TeamTab =
  | "directory"
  | "teams"
  | "invitations"
  | "roles"
  | "routing"
  | "performance";

const PAGE_SIZE = 10;

function isForbidden(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { status?: number }).status === 403
  );
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "TM";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function availabilityTone(
  status: AgentAvailabilityStatus,
): "success" | "warning" | "danger" | "info" | "neutral" {
  if (status === "online") return "success";
  if (status === "away" || status === "on_break") return "warning";
  if (status === "busy") return "danger";
  return "neutral";
}

function formatRelativeDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export default function TeamPage() {
  const [activeTab, setActiveTab] = useState<TeamTab>("directory");
  const [summary, setSummary] = useState<TeamDashboardSummary | null>(null);
  const [employees, setEmployees] = useState<TeamEmployeeRecord[]>([]);
  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [departments, setDepartments] = useState<TeamDepartment[]>([]);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [invitations, setInvitations] = useState<PendingInvite[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters & Pagination
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [teamFilter, setTeamFilter] = useState("all");
  const [availabilityFilter, setAvailabilityFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<"all" | "7d" | "30d">("all");
  const [page, setPage] = useState(1);

  // Bulk selection
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkTeamId, setBulkTeamId] = useState("");
  const [bulkRoleId, setBulkRoleId] = useState("");

  // Create employee form
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [roleId, setRoleId] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Invitations form
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRoleId, setInviteRoleId] = useState("");
  const [inviting, setInviting] = useState(false);

  // Profile Drawer
  const [profileUserId, setProfileUserId] = useState<string | null>(null);
  const [myAvailability, setMyAvailability] =
    useState<AgentAvailabilityStatus>("online");
  const [referenceNowMs, setReferenceNowMs] = useState(0);

  const fetchOverviewData = useCallback(async () => {
    const [overview, loadedRoles, loadedInvites] = await Promise.all([
      teamApi.getOverview(),
      settingsApi.listRoles(),
      settingsApi.listInvitations().catch(() => [] as PendingInvite[]),
    ]);
    return { overview, loadedRoles, loadedInvites };
  }, []);

  const applyOverviewData = useCallback(
    ({
      overview,
      loadedRoles,
      loadedInvites,
    }: {
      overview: Awaited<ReturnType<typeof teamApi.getOverview>>;
      loadedRoles: RoleItem[];
      loadedInvites: PendingInvite[];
    }) => {
      setSummary(overview.summary);
      setEmployees(overview.employees);
      setTeams(overview.teams);
      setDepartments(overview.departments);
      setRoles(loadedRoles);
      setInvitations(loadedInvites);
      setReferenceNowMs(Date.now());

      const defaultAgentRole =
        loadedRoles.find((r) => r.slug === "agent") ?? loadedRoles[0];
      if (defaultAgentRole) {
        setRoleId((prev) => prev || defaultAgentRole.id);
        setInviteRoleId((prev) => prev || defaultAgentRole.id);
        setBulkRoleId((prev) => prev || defaultAgentRole.id);
      }
      if (overview.teams[0]) {
        setBulkTeamId((prev) => prev || overview.teams[0]!.id);
      }
    },
    [],
  );

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    setError(null);
    setAccessDenied(false);
    try {
      const data = await fetchOverviewData();
      applyOverviewData(data);
    } catch (err) {
      if (isForbidden(err)) {
        setAccessDenied(true);
      } else {
        setError(
          err instanceof Error ? err.message : "Failed to load team directory",
        );
      }
    } finally {
      setLoading(false);
    }
  }, [applyOverviewData, fetchOverviewData]);

  useEffect(() => {
    let active = true;
    fetchOverviewData()
      .then((data) => {
        if (!active) return;
        applyOverviewData(data);
      })
      .catch((err) => {
        if (!active) return;
        if (isForbidden(err)) {
          setAccessDenied(true);
          return;
        }
        setError(
          err instanceof Error ? err.message : "Failed to load team directory",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applyOverviewData, fetchOverviewData]);

  // Real-time Socket.IO subscription for live availability & workload updates
  useEffect(() => {
    const socket = getWhatsAppSocket();
    if (!socket) return;
    const onAvailability = (payload: {
      userId?: string;
      availability?: AgentAvailabilityStatus;
    }) => {
      if (!payload?.userId || !payload.availability) return;
      setEmployees((prev) =>
        prev.map((e) =>
          e.id === payload.userId
            ? { ...e, availability: payload.availability! }
            : e,
        ),
      );
    };
    const onWorkload = () => {
      void loadDirectory();
    };
    socket.on("team:availability:updated", onAvailability);
    socket.on("team:assignment:updated", onWorkload);
    socket.on("team:workload:updated", onWorkload);
    return () => {
      socket.off("team:availability:updated", onAvailability);
      socket.off("team:assignment:updated", onWorkload);
      socket.off("team:workload:updated", onWorkload);
    };
  }, [loadDirectory]);

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !roleId) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest("/api/v1/auth/users", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          roleId,
          ...(password.trim() ? { password: password.trim() } : {}),
        }),
      });
      setNotice(`Employee account created for ${email.trim()}.`);
      setName("");
      setEmail("");
      setPassword("");
      setShowCreate(false);
      await loadDirectory();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create employee account",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRoleChange = async (userId: string, nextRoleId: string) => {
    setError(null);
    setNotice(null);
    const nextRole = roles.find((r) => r.id === nextRoleId);
    const prevEmployees = employees;
    if (nextRole) {
      setEmployees((prev) =>
        prev.map((m) =>
          m.id === userId
            ? { ...m, role: { ...m.role, id: nextRole.id, name: nextRole.name, slug: nextRole.slug } }
            : m,
        ),
      );
    }
    try {
      await apiRequest(`/api/v1/auth/users/${userId}`, {
        method: "PATCH",
        body: JSON.stringify({ roleId: nextRoleId }),
      });
      setNotice("Employee role updated.");
      await loadDirectory();
    } catch (err) {
      setEmployees(prevEmployees);
      setError(err instanceof Error ? err.message : "Failed to update role");
    }
  };

  const handleToggleStatus = async (member: TeamEmployeeRecord) => {
    setError(null);
    setNotice(null);
    const nextStatus = member.status === "active" ? "suspended" : "active";
    const prevEmployees = employees;
    setEmployees((prev) =>
      prev.map((m) => (m.id === member.id ? { ...m, status: nextStatus } : m)),
    );
    const endpoint =
      member.status === "active"
        ? `/api/v1/auth/users/${member.id}/suspend`
        : `/api/v1/auth/users/${member.id}/reactivate`;
    try {
      await apiRequest(endpoint, { method: "POST" });
      setNotice(
        `${member.name} is now ${nextStatus === "active" ? "Active" : "Suspended"}.`,
      );
    } catch (err) {
      setEmployees(prevEmployees);
      setError(
        err instanceof Error ? err.message : "Failed to update account status",
      );
    }
  };

  const handleResetPassword = async (member: TeamEmployeeRecord) => {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/v1/auth/users/${member.id}/reset-password`, {
        method: "POST",
      });
      setNotice(`Password reset initiated for ${member.email}.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to initiate password reset",
      );
    }
  };

  const handleMyAvailabilityChange = async (next: AgentAvailabilityStatus) => {
    setMyAvailability(next);
    try {
      await teamApi.updateMyAvailability(next);
      setNotice(`Your status is now ${next.replace("_", " ")}.`);
      await loadDirectory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update status");
    }
  };

  const handleBulkAction = async (
    action: "activate" | "suspend" | "assign_team" | "change_role" | "reset_password",
  ) => {
    if (selectedIds.length === 0) return;
    setError(null);
    setNotice(null);
    try {
      const res = await teamApi.bulkAction({
        userIds: selectedIds,
        action,
        ...(action === "assign_team" ? { teamId: bulkTeamId } : {}),
        ...(action === "change_role" ? { roleId: bulkRoleId } : {}),
      });
      setNotice(
        `Bulk action completed: ${res.updated} updated${res.skipped ? `, ${res.skipped} skipped` : ""}.`,
      );
      setSelectedIds([]);
      await loadDirectory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bulk action failed");
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || !inviteRoleId) return;
    setInviting(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest("/api/v1/auth/invitations", {
        method: "POST",
        body: JSON.stringify({
          email: inviteEmail.trim(),
          roleId: inviteRoleId,
        }),
      });
      setInviteEmail("");
      setNotice("Invitation sent.");
      await loadDirectory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send invitation");
    } finally {
      setInviting(false);
    }
  };

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return employees.filter((m) => {
      if (roleFilter !== "all" && m.role.id !== roleFilter) return false;
      if (teamFilter !== "all" && !m.teams.some((t) => t.id === teamFilter)) {
        return false;
      }
      if (availabilityFilter !== "all" && m.availability !== availabilityFilter) {
        return false;
      }
      if (dateFilter !== "all") {
        const days = dateFilter === "7d" ? 7 : 30;
        const createdMs = new Date(m.createdAt).getTime();
        if (
          referenceNowMs !== null &&
          Number.isFinite(createdMs) &&
          referenceNowMs - createdMs > days * 86400000
        ) {
          return false;
        }
      }
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.employeeCode.toLowerCase().includes(q) ||
        m.role.name.toLowerCase().includes(q)
      );
    });
  }, [
    employees,
    roleFilter,
    teamFilter,
    availabilityFilter,
    dateFilter,
    referenceNowMs,
    searchQuery,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / PAGE_SIZE));
  const pagedEmployees = useMemo(() => {
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredEmployees.slice(start, start + PAGE_SIZE);
  }, [filteredEmployees, page, totalPages]);

  const kpiCards = [
    {
      label: "Total Employees",
      value: summary?.totalEmployees ?? employees.length,
      icon: Users,
      tone: "text-[#EAF0F6]",
    },
    {
      label: "Active Members",
      value: summary?.activeMembers ?? 0,
      icon: UserCheck,
      tone: "text-[#1FD19A]",
    },
    {
      label: "Online Agents",
      value: summary?.onlineAgents ?? 0,
      icon: Activity,
      tone: "text-emerald-300",
    },
    {
      label: "Offline Agents",
      value: summary?.offlineAgents ?? 0,
      icon: UserX,
      tone: "text-[#93A1B0]",
    },
    {
      label: "Active Conversations",
      value: summary?.activeConversations ?? 0,
      icon: MessageSquare,
      tone: "text-sky-300",
    },
    {
      label: "Pending Invitations",
      value: summary?.pendingInvitations ?? invitations.length,
      icon: Mail,
      tone: "text-amber-300",
    },
  ];

  return (
    <AppShell
      searchPlaceholder="Search members, IDs, or emails..."
      searchValue={searchQuery}
      onSearchChange={(val) => {
        setSearchQuery(val);
        setPage(1);
      }}
    >
      <div className="space-y-6 bg-[#0A0F14] text-[#EAF0F6]">
        {/* Header */}
        <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[#EAF0F6]">
              Team Management
            </h1>
            <p className="mt-1 text-[13px] text-[#93A1B0]">
              Manage employees, departments, RBAC roles, WhatsApp routing, and live
              agent availability.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-2 rounded-lg border border-[#1C2733] bg-[#0D141B] px-3 py-2 text-xs text-[#93A1B0]">
              <span>My Status:</span>
              <select
                aria-label="My availability status"
                value={myAvailability}
                onChange={(e) =>
                  void handleMyAvailabilityChange(
                    e.target.value as AgentAvailabilityStatus,
                  )
                }
                className="bg-transparent font-medium text-[#1FD19A] focus:outline-none cursor-pointer"
              >
                <option value="online" className="bg-[#0D141B] text-[#EAF0F6]">
                  Online
                </option>
                <option value="away" className="bg-[#0D141B] text-[#EAF0F6]">
                  Away
                </option>
                <option value="busy" className="bg-[#0D141B] text-[#EAF0F6]">
                  Busy
                </option>
                <option value="on_break" className="bg-[#0D141B] text-[#EAF0F6]">
                  On Break
                </option>
                <option value="offline" className="bg-[#0D141B] text-[#EAF0F6]">
                  Offline
                </option>
              </select>
            </label>
            <button
              type="button"
              onClick={() => void loadDirectory()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#1C2733] bg-[#0D141B] px-3 py-2 text-xs font-medium text-[#EAF0F6] hover:border-[#2C3C4E] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
            {!accessDenied && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    void teamApi
                      .downloadCsvExport()
                      .catch((err) =>
                        setError(
                          err instanceof Error ? err.message : "Export failed",
                        ),
                      )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#1C2733] bg-[#0D141B] px-3 py-2 text-xs font-medium text-[#EAF0F6] hover:border-[#1FD19A]/40 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("directory");
                    setShowCreate((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1FD19A] px-3.5 py-2 text-xs font-semibold text-[#062118] hover:opacity-95 cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Add Employee
                </button>
              </>
            )}
          </div>
        </header>

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-300">
            {error}
          </div>
        )}

        {notice && (
          <div className="rounded-xl border border-[#1FD19A]/30 bg-[#1FD19A]/10 px-4 py-3 text-xs font-medium text-[#1FD19A]">
            {notice}
          </div>
        )}

        {accessDenied ? (
          <div
            role="status"
            className="rounded-xl border border-[#1C2733] bg-[#0D141B] px-6 py-12 text-center"
          >
            <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#1FD19A]/10 text-[#1FD19A]">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-lg font-semibold text-[#EAF0F6]">
              Admins only
            </h2>
            <p className="mx-auto mt-1 max-w-md text-xs text-[#93A1B0]">
              Your account doesn&rsquo;t have permission to view the team
              administration console. Ask an administrator to grant access.
            </p>
            <button
              type="button"
              onClick={() => void loadDirectory()}
              className="mt-5 inline-flex items-center gap-2 rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3.5 py-2 text-xs font-medium text-[#EAF0F6] hover:border-[#1FD19A]/40 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Check again
            </button>
          </div>
        ) : (
          <>
            {/* 6 KPI Cards */}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
              {kpiCards.map((kpi) => {
                const Icon = kpi.icon;
                return (
                  <div
                    key={kpi.label}
                    className="rounded-xl border border-[#1C2733] bg-[#0D141B] px-4 py-3"
                  >
                    <div className="flex items-center justify-between text-[11px] font-medium text-[#93A1B0]">
                      <span>{kpi.label}</span>
                      <Icon className="h-3.5 w-3.5 text-[#64748B]" />
                    </div>
                    <p
                      className={cn(
                        "mt-1.5 text-xl font-semibold tabular-nums",
                        kpi.tone,
                      )}
                    >
                      {kpi.value}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Navigation Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-[#1C2733] pb-3">
              {(
                [
                  ["directory", "Directory", Users],
                  ["teams", "Teams & Departments", Building2],
                  ["invitations", `Invitations (${invitations.length})`, Mail],
                  ["roles", "Roles & Permissions", Shield],
                  ["routing", "Routing & WhatsApp", Workflow],
                  ["performance", "Performance", BarChart3],
                ] as [TeamTab, string, typeof Users][]
              ).map(([key, label, Icon]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition cursor-pointer",
                    activeTab === key
                      ? "bg-[#1FD19A]/15 text-[#1FD19A] border border-[#1FD19A]/30"
                      : "text-[#93A1B0] hover:bg-[#0D141B] hover:text-[#EAF0F6] border border-transparent",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>

            {activeTab === "directory" && (
              <div className="space-y-4">
                {showCreate && (
                  <form
                    onSubmit={handleCreateEmployee}
                    className="rounded-xl border border-[#1C2733] bg-[#0D141B] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-[#EAF0F6]">
                        Create Employee Account
                      </h2>
                      <button
                        type="button"
                        onClick={() => setShowCreate(false)}
                        className="text-[#93A1B0] hover:text-[#EAF0F6] cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                      <div>
                        <label className="block text-xs font-medium text-[#93A1B0] mb-1">
                          Full Name
                        </label>
                        <input
                          type="text"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Maya Lin"
                          className="w-full rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6] focus:border-[#1FD19A] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#93A1B0] mb-1">
                          Work Email
                        </label>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="maya@company.com"
                          className="w-full rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6] focus:border-[#1FD19A] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#93A1B0] mb-1">
                          Role
                        </label>
                        <select
                          value={roleId}
                          onChange={(e) => setRoleId(e.target.value)}
                          className="w-full rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6] focus:border-[#1FD19A] focus:outline-none"
                        >
                          {roles.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#93A1B0] mb-1">
                          Initial Password
                        </label>
                        <input
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Min 8 characters"
                          className="w-full rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6] focus:border-[#1FD19A] focus:outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1FD19A] px-4 py-2 text-xs font-semibold text-[#062118] hover:opacity-95 disabled:opacity-50 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {submitting ? "Creating..." : "Create Account"}
                      </button>
                    </div>
                  </form>
                )}

                {/* Filter Bar */}
                <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-[#1C2733] bg-[#0D141B] p-3">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#64748B]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setPage(1);
                      }}
                      placeholder="Search name, email, or employee ID..."
                      className="w-full rounded-lg border border-[#1C2733] bg-[#0A0F14] ps-8 pe-3 py-1.5 text-xs text-[#EAF0F6] placeholder-[#64748B] focus:border-[#1FD19A] focus:outline-none"
                    />
                  </div>
                  <select
                    aria-label="Filter by role"
                    value={roleFilter}
                    onChange={(e) => {
                      setRoleFilter(e.target.value);
                      setPage(1);
                    }}
                    className="rounded-lg border border-[#1C2733] bg-[#0A0F14] px-2.5 py-1.5 text-xs text-[#EAF0F6]"
                  >
                    <option value="all">All roles</option>
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter by team"
                    value={teamFilter}
                    onChange={(e) => {
                      setTeamFilter(e.target.value);
                      setPage(1);
                    }}
                    className="rounded-lg border border-[#1C2733] bg-[#0A0F14] px-2.5 py-1.5 text-xs text-[#EAF0F6]"
                  >
                    <option value="all">All teams</option>
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter by availability"
                    value={availabilityFilter}
                    onChange={(e) => {
                      setAvailabilityFilter(e.target.value);
                      setPage(1);
                    }}
                    className="rounded-lg border border-[#1C2733] bg-[#0A0F14] px-2.5 py-1.5 text-xs text-[#EAF0F6]"
                  >
                    <option value="all">All availability</option>
                    <option value="online">Online</option>
                    <option value="away">Away</option>
                    <option value="busy">Busy</option>
                    <option value="on_break">On Break</option>
                    <option value="offline">Offline</option>
                  </select>
                  <select
                    aria-label="Filter by joined date"
                    value={dateFilter}
                    onChange={(e) => {
                      setReferenceNowMs(Date.now());
                      setDateFilter(e.target.value as "all" | "7d" | "30d");
                      setPage(1);
                    }}
                    className="rounded-lg border border-[#1C2733] bg-[#0A0F14] px-2.5 py-1.5 text-xs text-[#EAF0F6]"
                  >
                    <option value="all">Any join date</option>
                    <option value="7d">Joined last 7d</option>
                    <option value="30d">Joined last 30d</option>
                  </select>
                </div>

                {/* Bulk Actions Bar */}
                {selectedIds.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1FD19A]/30 bg-[#1FD19A]/10 px-4 py-2.5 text-xs">
                    <span className="font-medium text-[#1FD19A]">
                      {selectedIds.length} employee(s) selected
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleBulkAction("activate")}
                        className="rounded-md border border-[#1C2733] bg-[#0D141B] px-2.5 py-1 text-[#EAF0F6] hover:border-[#1FD19A]/40 cursor-pointer"
                      >
                        Activate
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleBulkAction("suspend")}
                        className="rounded-md border border-[#1C2733] bg-[#0D141B] px-2.5 py-1 text-red-300 hover:border-red-500/40 cursor-pointer"
                      >
                        Suspend
                      </button>
                      {teams.length > 0 && (
                        <div className="inline-flex items-center gap-1">
                          <select
                            value={bulkTeamId}
                            onChange={(e) => setBulkTeamId(e.target.value)}
                            className="rounded-md border border-[#1C2733] bg-[#0D141B] px-2 py-1 text-[#EAF0F6]"
                          >
                            {teams.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => void handleBulkAction("assign_team")}
                            className="rounded-md border border-[#1C2733] bg-[#0D141B] px-2.5 py-1 text-[#EAF0F6] cursor-pointer"
                          >
                            Assign Team
                          </button>
                        </div>
                      )}
                      {roles.length > 0 && (
                        <div className="inline-flex items-center gap-1">
                          <select
                            value={bulkRoleId}
                            onChange={(e) => setBulkRoleId(e.target.value)}
                            className="rounded-md border border-[#1C2733] bg-[#0D141B] px-2 py-1 text-[#EAF0F6]"
                          >
                            {roles.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => void handleBulkAction("change_role")}
                            className="rounded-md border border-[#1C2733] bg-[#0D141B] px-2.5 py-1 text-[#EAF0F6] cursor-pointer"
                          >
                            Set Role
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Employee Directory Table */}
                <div className="rounded-xl border border-[#1C2733] bg-[#0D141B] overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#1C2733] text-[11px] uppercase tracking-wider text-[#93A1B0]">
                          <th className="px-3 py-3 w-8">
                            <input
                              type="checkbox"
                              aria-label="Select all visible employees"
                              checked={
                                pagedEmployees.length > 0 &&
                                pagedEmployees.every((e) =>
                                  selectedIds.includes(e.id),
                                )
                              }
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedIds(pagedEmployees.map((m) => m.id));
                                } else {
                                  setSelectedIds([]);
                                }
                              }}
                            />
                          </th>
                          <th className="px-3 py-3">Employee</th>
                          <th className="px-3 py-3">ID</th>
                          <th className="px-3 py-3">Role</th>
                          <th className="px-3 py-3">Department / Team</th>
                          <th className="px-3 py-3">WhatsApp Access</th>
                          <th className="px-3 py-3">Chats</th>
                          <th className="px-3 py-3">Availability</th>
                          <th className="px-3 py-3">Last Active</th>
                          <th className="px-3 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1C2733]">
                        {loading ? (
                          <tr>
                            <td
                              colSpan={10}
                              className="px-4 py-10 text-center text-[#93A1B0]"
                            >
                              Loading team directory...
                            </td>
                          </tr>
                        ) : pagedEmployees.length === 0 ? (
                          <tr>
                            <td
                              colSpan={10}
                              className="px-4 py-10 text-center text-[#93A1B0]"
                            >
                              No employees match the current filters.
                            </td>
                          </tr>
                        ) : (
                          pagedEmployees.map((member) => {
                            const waCount = member.whatsappAccess.filter(
                              (a) => a.canSend,
                            ).length;
                            return (
                              <tr
                                key={member.id}
                                className="hover:bg-[#111A24]/70 transition-colors"
                              >
                                <td className="px-3 py-3">
                                  <input
                                    type="checkbox"
                                    aria-label={`Select ${member.name}`}
                                    checked={selectedIds.includes(member.id)}
                                    onChange={(e) =>
                                      setSelectedIds((prev) =>
                                        e.target.checked
                                          ? [...prev, member.id]
                                          : prev.filter((id) => id !== member.id),
                                      )
                                    }
                                  />
                                </td>
                                <td className="px-3 py-3">
                                  <button
                                    type="button"
                                    onClick={() => setProfileUserId(member.id)}
                                    className="flex items-center gap-2.5 text-left group cursor-pointer"
                                  >
                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#1FD19A]/30 bg-[#1FD19A]/15 text-[11px] font-semibold text-[#1FD19A]">
                                      {getInitials(member.name)}
                                    </span>
                                    <div className="min-w-0">
                                      <p className="font-semibold text-[#EAF0F6] group-hover:text-[#1FD19A] truncate">
                                        {member.name}
                                      </p>
                                      <p className="text-[11px] text-[#93A1B0] truncate">
                                        {member.email}
                                      </p>
                                    </div>
                                  </button>
                                </td>
                                <td className="px-3 py-3 font-mono text-[11px] text-[#93A1B0]">
                                  {member.employeeCode}
                                </td>
                                <td className="px-3 py-3">
                                  <select
                                    aria-label={`Role for ${member.name}`}
                                    value={member.role.id}
                                    onChange={(e) =>
                                      void handleRoleChange(
                                        member.id,
                                        e.target.value,
                                      )
                                    }
                                    className="rounded-md border border-[#1C2733] bg-[#0A0F14] px-2 py-1 text-xs text-[#EAF0F6]"
                                  >
                                    {roles.map((r) => (
                                      <option key={r.id} value={r.id}>
                                        {r.name}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                                <td className="px-3 py-3">
                                  <p className="text-[#EAF0F6]">
                                    {member.departmentName ?? "—"}
                                  </p>
                                  <p className="text-[11px] text-[#93A1B0]">
                                    {member.teams.length > 0
                                      ? member.teams.map((t) => t.name).join(", ")
                                      : "No team"}
                                  </p>
                                </td>
                                <td className="px-3 py-3">
                                  <StatusBadge
                                    label={
                                      waCount > 0
                                        ? `${waCount} line${waCount > 1 ? "s" : ""}`
                                        : "No lines"
                                    }
                                    tone={waCount > 0 ? "info" : "neutral"}
                                  />
                                </td>
                                <td className="px-3 py-3 tabular-nums text-[#EAF0F6]">
                                  {member.activeConversations} /{" "}
                                  {member.maxActiveChats}
                                </td>
                                <td className="px-3 py-3">
                                  <div className="flex flex-col gap-1">
                                    <StatusBadge
                                      label={member.availability.replace("_", " ")}
                                      tone={availabilityTone(member.availability)}
                                      dot
                                    />
                                    {member.status === "suspended" && (
                                      <span className="text-[10px] text-red-400">
                                        Suspended
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="px-3 py-3 text-[#93A1B0] whitespace-nowrap">
                                  {formatRelativeDate(member.lastActiveAt)}
                                </td>
                                <td className="px-3 py-3 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setProfileUserId(member.id)}
                                      className="rounded-md border border-[#1C2733] bg-[#0A0F14] px-2 py-1 text-[11px] font-medium text-[#EAF0F6] hover:border-[#1FD19A]/40 cursor-pointer"
                                    >
                                      Profile
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleResetPassword(member)}
                                      title="Reset password"
                                      className="rounded-md border border-[#1C2733] bg-[#0A0F14] p-1 text-[#93A1B0] hover:text-[#EAF0F6] cursor-pointer"
                                    >
                                      <KeyRound className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleToggleStatus(member)}
                                      className={cn(
                                        "rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer",
                                        member.status === "active"
                                          ? "border-red-500/30 bg-red-500/10 text-red-300"
                                          : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
                                      )}
                                    >
                                      {member.status === "active"
                                        ? "Suspend"
                                        : "Activate"}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                  {/* Pagination */}
                  <div className="flex items-center justify-between border-t border-[#1C2733] px-4 py-2.5 text-xs text-[#93A1B0]">
                    <span>
                      Showing {pagedEmployees.length} of {filteredEmployees.length}{" "}
                      employees
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="rounded-md border border-[#1C2733] px-2.5 py-1 disabled:opacity-40 cursor-pointer"
                      >
                        Prev
                      </button>
                      <span className="tabular-nums">
                        Page {Math.min(page, totalPages)} / {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={page >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        className="rounded-md border border-[#1C2733] px-2.5 py-1 disabled:opacity-40 cursor-pointer"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "teams" && (
              <TeamsDepartmentsTab
                departments={departments}
                teams={teams}
                employees={employees}
                onReload={loadDirectory}
              />
            )}

            {activeTab === "invitations" && (
              <div className="space-y-4">
                <form
                  onSubmit={handleSendInvite}
                  className="rounded-xl border border-[#1C2733] bg-[#0D141B] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
                >
                  <div>
                    <label className="block text-xs font-medium text-[#93A1B0] mb-1">
                      Invite Email
                    </label>
                    <input
                      type="email"
                      required
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="colleague@company.com"
                      className="w-full rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#93A1B0] mb-1">
                      Role
                    </label>
                    <select
                      value={inviteRoleId}
                      onChange={(e) => setInviteRoleId(e.target.value)}
                      className="w-full rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6]"
                    >
                      {roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={inviting}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1FD19A] px-4 py-2 text-xs font-semibold text-[#062118] hover:opacity-95 disabled:opacity-50 cursor-pointer"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    {inviting ? "Sending..." : "Send Invitation"}
                  </button>
                </form>

                <div className="rounded-xl border border-[#1C2733] bg-[#0D141B] divide-y divide-[#1C2733]">
                  {invitations.length === 0 ? (
                    <p className="px-4 py-10 text-center text-xs text-[#93A1B0]">
                      No pending invitations.
                    </p>
                  ) : (
                    invitations.map((inv) => (
                      <div
                        key={inv.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                      >
                        <div>
                          <p className="font-medium text-[#EAF0F6]">{inv.email}</p>
                          <p className="text-[11px] text-[#93A1B0]">
                            Role: {inv.roleName} · Expires{" "}
                            {formatRelativeDate(inv.expiresAt)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge label="Pending" tone="warning" dot />
                          <button
                            type="button"
                            onClick={async () => {
                              await settingsApi.resendInvitation(inv.id);
                              setNotice(`Resent invitation to ${inv.email}.`);
                              await loadDirectory();
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-[#1C2733] bg-[#0A0F14] px-2.5 py-1 text-[#EAF0F6] cursor-pointer"
                          >
                            <RotateCw className="h-3 w-3" />
                            Resend
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await settingsApi.revokeInvitation(inv.id);
                              setNotice(`Revoked invitation for ${inv.email}.`);
                              await loadDirectory();
                            }}
                            className="rounded-md border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-red-300 cursor-pointer"
                          >
                            Revoke
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {activeTab === "roles" && <PermissionsMatrixSection />}

            {activeTab === "routing" && (
              <RoutingWhatsAppTab
                employees={employees}
                teams={teams}
                onReload={loadDirectory}
              />
            )}

            {activeTab === "performance" && <PerformanceShiftsTab />}
          </>
        )}
      </div>

      <EmployeeProfileDrawer
        userId={profileUserId}
        teams={teams}
        departments={departments}
        orgTimezone={summary?.organizationTimezone ?? "UTC"}
        onClose={() => setProfileUserId(null)}
        onSaved={() => void loadDirectory()}
      />
    </AppShell>
  );
}
