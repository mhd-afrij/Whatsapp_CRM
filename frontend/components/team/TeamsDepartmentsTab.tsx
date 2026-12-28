"use client";

import { useState } from "react";
import type {
  TeamDepartment,
  TeamEmployeeRecord,
  TeamRoutingMode,
  TeamSummary,
} from "@whatsapp-crm/shared";
import { Building2, Plus, Trash2, Users } from "lucide-react";
import { ConfirmationModal, StatusBadge } from "@/components/shared/CrmPrimitives";
import { teamApi } from "@/lib/team-api";

export function TeamsDepartmentsTab({
  departments,
  teams,
  employees,
  onReload,
}: {
  departments: TeamDepartment[];
  teams: TeamSummary[];
  employees: TeamEmployeeRecord[];
  onReload: () => Promise<void>;
}) {
  const [deptName, setDeptName] = useState("");
  const [deptDesc, setDeptDesc] = useState("");
  const [teamName, setTeamName] = useState("");
  const [teamDesc, setTeamDesc] = useState("");
  const [teamDeptId, setTeamDeptId] = useState(departments[0]?.id ?? "");
  const [teamLeaderId, setTeamLeaderId] = useState("");
  const [routingMode, setRoutingMode] = useState<TeamRoutingMode>("manual");
  const [maxChats, setMaxChats] = useState(10);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<TeamSummary | null>(null);
  const [transferToTeamId, setTransferToTeamId] = useState("");

  const handleCreateDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptName.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await teamApi.createDepartment({ name: deptName.trim(), description: deptDesc.trim() });
      setDeptName("");
      setDeptDesc("");
      setNotice("Department created.");
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create department");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamName.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await teamApi.createTeam({
        name: teamName.trim(),
        description: teamDesc.trim(),
        departmentId: teamDeptId || null,
        leaderUserId: teamLeaderId || null,
        routingMode,
        maxChatsPerAgent: maxChats,
      });
      setTeamName("");
      setTeamDesc("");
      setNotice("Team created.");
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create team");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeleteTeam = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await teamApi.deleteTeam(
        deleteTarget.id,
        deleteTarget.memberCount > 0 ? transferToTeamId : undefined,
      );
      setDeleteTarget(null);
      setTransferToTeamId("");
      setNotice(`Team "${deleteTarget.name}" removed.`);
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete team");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="rounded-xl border border-[#1C2733] bg-[#0D141B] p-4 space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#1FD19A]" />
            <h2 className="text-sm font-semibold text-[#EAF0F6]">Departments</h2>
          </div>
          <form onSubmit={handleCreateDepartment} className="space-y-2.5">
            <input
              type="text"
              required
              placeholder="Department name"
              value={deptName}
              onChange={(e) => setDeptName(e.target.value)}
              className="w-full rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6] placeholder-[#64748B] focus:border-[#1FD19A] focus:outline-none"
            />
            <input
              type="text"
              placeholder="Description (optional)"
              value={deptDesc}
              onChange={(e) => setDeptDesc(e.target.value)}
              className="w-full rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6] placeholder-[#64748B] focus:border-[#1FD19A] focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#1FD19A] px-3 py-2 text-xs font-semibold text-[#062118] hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Department
            </button>
          </form>
          <div className="space-y-2 pt-2 border-t border-[#1C2733]">
            {departments.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-[#EAF0F6]">{d.name}</p>
                  {d.description && (
                    <p className="truncate text-[11px] text-[#93A1B0]">{d.description}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    setError(null);
                    try {
                      await teamApi.deleteDepartment(d.id);
                      await onReload();
                    } catch (err) {
                      setError(
                        err instanceof Error ? err.message : "Failed to delete department",
                      );
                    }
                  }}
                  aria-label={`Delete ${d.name}`}
                  className="text-[#93A1B0] hover:text-red-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-2 rounded-xl border border-[#1C2733] bg-[#0D141B] p-4 space-y-4">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#1FD19A]" />
            <h2 className="text-sm font-semibold text-[#EAF0F6]">Teams & Routing</h2>
          </div>
          <form onSubmit={handleCreateTeam} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              placeholder="Team name (e.g. Enterprise Sales)"
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              className="rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6] placeholder-[#64748B] focus:border-[#1FD19A] focus:outline-none"
            />
            <select
              value={teamDeptId}
              onChange={(e) => setTeamDeptId(e.target.value)}
              className="rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6] focus:border-[#1FD19A] focus:outline-none"
            >
              <option value="">No department</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <select
              value={teamLeaderId}
              onChange={(e) => setTeamLeaderId(e.target.value)}
              className="rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6] focus:border-[#1FD19A] focus:outline-none"
            >
              <option value="">Team Leader (optional)</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Team description"
              value={teamDesc}
              onChange={(e) => setTeamDesc(e.target.value)}
              className="rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6] placeholder-[#64748B] focus:border-[#1FD19A] focus:outline-none"
            />
            <select
              value={routingMode}
              onChange={(e) => setRoutingMode(e.target.value as TeamRoutingMode)}
              className="rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6] focus:border-[#1FD19A] focus:outline-none"
            >
              <option value="manual">Routing: Manual</option>
              <option value="round_robin">Routing: Round-robin</option>
              <option value="least_loaded">Routing: Least loaded</option>
            </select>
            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                max={200}
                value={maxChats}
                onChange={(e) => setMaxChats(Number(e.target.value) || 10)}
                title="Max chats per agent"
                className="w-20 rounded-lg border border-[#1C2733] bg-[#0A0F14] px-2.5 py-2 text-xs text-[#EAF0F6] tabular-nums"
              />
              <button
                type="submit"
                disabled={busy}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1FD19A] px-3 py-2 text-xs font-semibold text-[#062118] hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Create Team
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
            {teams.map((team) => (
              <div
                key={team.id}
                className="rounded-xl border border-[#1C2733] bg-[#0A0F14] p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[#EAF0F6] truncate">
                      {team.name}
                    </h3>
                    <p className="text-[11px] text-[#93A1B0] truncate">
                      {team.departmentName ?? "Unassigned Dept"} · Leader:{" "}
                      {team.leaderName ?? "None"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge
                      label={team.routingMode.replace("_", " ")}
                      tone="info"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteTarget(team);
                        const fallback = teams.find((t) => t.id !== team.id);
                        setTransferToTeamId(fallback?.id ?? "");
                      }}
                      aria-label={`Delete team ${team.name}`}
                      className="text-[#93A1B0] hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                {team.description && (
                  <p className="text-xs text-[#93A1B0] line-clamp-2">{team.description}</p>
                )}
                <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                  <div className="rounded-lg border border-[#1C2733] bg-[#0D141B] py-1.5">
                    <p className="text-[10px] text-[#93A1B0]">Members</p>
                    <p className="text-xs font-semibold text-[#EAF0F6] tabular-nums">
                      {team.memberCount}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#1C2733] bg-[#0D141B] py-1.5">
                    <p className="text-[10px] text-[#93A1B0]">Active Chats</p>
                    <p className="text-xs font-semibold text-[#1FD19A] tabular-nums">
                      {team.activeConversations}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#1C2733] bg-[#0D141B] py-1.5">
                    <p className="text-[10px] text-[#93A1B0]">Resolved</p>
                    <p className="text-xs font-semibold text-[#EAF0F6] tabular-nums">
                      {team.resolvedConversations}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <ConfirmationModal
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        title={`Delete team "${deleteTarget?.name ?? ""}"`}
        description={
          deleteTarget && deleteTarget.memberCount > 0
            ? `This team currently has ${deleteTarget.memberCount} member(s). Choose a destination team to safely transfer them before deletion.`
            : "This team has no active members and will be permanently removed."
        }
        confirmLabel="Delete Team"
        destructive
        busy={busy}
        onConfirm={handleConfirmDeleteTeam}
      >
        {deleteTarget && deleteTarget.memberCount > 0 && (
          <div>
            <label className="block text-xs font-medium text-[#93A1B0] mb-1">
              Transfer members to
            </label>
            <select
              value={transferToTeamId}
              onChange={(e) => setTransferToTeamId(e.target.value)}
              className="w-full rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6]"
            >
              {teams
                .filter((t) => t.id !== deleteTarget.id)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.memberCount} members)
                  </option>
                ))}
            </select>
          </div>
        )}
      </ConfirmationModal>
    </div>
  );
}
