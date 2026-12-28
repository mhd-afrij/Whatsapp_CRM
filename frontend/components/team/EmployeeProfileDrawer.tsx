"use client";

import { useEffect, useState } from "react";
import type {
  AgentAvailabilityStatus,
  EmployeeHoliday,
  EmployeeWorkingSchedule,
  TeamDepartment,
  TeamSummary,
} from "@whatsapp-crm/shared";
import { Calendar, Check, Clock, Mail, Plus, Shield, Trash2 } from "lucide-react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { StatusBadge } from "@/components/shared/CrmPrimitives";
import { teamApi, type EmployeeProfilePayload } from "@/lib/team-api";
import { cn } from "@/lib/utils";

type ProfileTab =
  | "overview"
  | "conversations"
  | "activity"
  | "performance"
  | "permissions"
  | "schedule";

const DAYS: Array<keyof EmployeeWorkingSchedule["weekly"]> = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

const AVAILABILITY_OPTIONS: { value: AgentAvailabilityStatus; label: string }[] = [
  { value: "online", label: "Online" },
  { value: "away", label: "Away" },
  { value: "busy", label: "Busy" },
  { value: "on_break", label: "On Break" },
  { value: "offline", label: "Offline" },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "TM";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function availabilityTone(
  status: AgentAvailabilityStatus,
): "success" | "warning" | "danger" | "neutral" {
  if (status === "online") return "success";
  if (status === "away" || status === "on_break") return "warning";
  if (status === "busy") return "danger";
  return "neutral";
}

export function EmployeeProfileDrawer({
  userId,
  teams,
  departments,
  orgTimezone,
  onClose,
  onSaved,
}: {
  userId: string | null;
  teams: TeamSummary[];
  departments: TeamDepartment[];
  orgTimezone: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [tab, setTab] = useState<ProfileTab>("overview");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [profile, setProfile] = useState<EmployeeProfilePayload | null>(null);

  const [employeeCode, setEmployeeCode] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [availability, setAvailability] = useState<AgentAvailabilityStatus>("online");
  const [maxActiveChats, setMaxActiveChats] = useState(10);
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);
  const [waGrants, setWaGrants] = useState<
    { accountId: string; accountLabel: string; canSend: boolean; canManage: boolean }[]
  >([]);
  const [schedule, setSchedule] = useState<EmployeeWorkingSchedule | null>(null);
  const [holidays, setHolidays] = useState<EmployeeHoliday[]>([]);
  const [newHolidayDate, setNewHolidayDate] = useState("");
  const [newHolidayLabel, setNewHolidayLabel] = useState("");

  useEffect(() => {
    if (!userId) return;
    let active = true;
    teamApi
      .getEmployeeProfile(userId)
      .then((data) => {
        if (!active) return;
        setLoading(false);
        setError(null);
        setNotice(null);
        setTab("overview");
        setProfile(data);
        setEmployeeCode(data.employee.employeeCode);
        setDepartmentId(data.employee.departmentId ?? "");
        setAvailability(data.employee.availability);
        setMaxActiveChats(data.employee.maxActiveChats);
        setSelectedTeamIds(data.employee.teams.map((t) => t.id));
        setWaGrants(
          data.employee.whatsappAccess.map((a) => ({
            accountId: a.accountId,
            accountLabel: a.accountLabel,
            canSend: a.canSend,
            canManage: a.canManage,
          })),
        );
        setSchedule(data.employee.workingSchedule);
        setHolidays(data.employee.holidays);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load profile");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  const handleSaveOverview = async () => {
    if (!userId) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await teamApi.updateEmployeeProfile(userId, {
        employeeCode,
        departmentId: departmentId || null,
        availability,
        maxActiveChats,
        teamIds: selectedTeamIds,
        whatsappAccess: waGrants.map((g) => ({
          accountId: g.accountId,
          canSend: g.canSend,
          canManage: g.canManage,
        })),
      });
      setNotice("Employee profile updated.");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update employee");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSchedule = async () => {
    if (!userId || !schedule) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await teamApi.updateEmployeeProfile(userId, {
        workingSchedule: { ...schedule, timezone: orgTimezone || schedule.timezone },
        holidays,
      });
      setNotice("Working schedule & holidays saved.");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save schedule");
    } finally {
      setSaving(false);
    }
  };

  const emp = profile?.employee;

  return (
    <Sheet
      open={Boolean(userId)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        title={emp ? `${emp.name} — Employee Profile` : "Employee Profile"}
        side="right"
        className="w-full sm:w-[580px] lg:w-[620px] border-[#1C2733] bg-[#0D141B] text-[#EAF0F6] p-0 shadow-2xl"
      >
        <div className="flex h-full min-h-0 flex-col">
          {/* Header */}
          <div className="border-b border-[#1C2733] bg-[#0A0F14]/70 px-6 py-5 pr-12 shrink-0">
            {emp ? (
              <div className="flex items-start gap-3.5">
                <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#1FD19A]/35 bg-[#1FD19A]/15 text-sm font-semibold text-[#1FD19A]">
                  {getInitials(emp.name)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-[#EAF0F6] truncate">
                      {emp.name}
                    </h2>
                    <StatusBadge label={emp.role.name} tone="info" />
                    <StatusBadge
                      label={availability.replace("_", " ")}
                      tone={availabilityTone(availability)}
                      dot
                    />
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#93A1B0]">
                    <span className="inline-flex items-center gap-1 truncate">
                      <Mail className="h-3 w-3 shrink-0" />
                      {emp.email}
                    </span>
                    <span className="font-mono text-[11px] text-[#64748B]">
                      {emp.employeeCode}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div>
                <h2 className="text-base font-semibold text-[#EAF0F6]">
                  Employee Profile
                </h2>
                <p className="mt-0.5 text-xs text-[#93A1B0]">
                  Loading employee record...
                </p>
              </div>
            )}

            {/* Single-row horizontal tab bar */}
            {!loading && emp && (
              <div className="mt-4 flex items-center gap-1 overflow-x-auto pb-0.5 [scrollbar-width:none]">
                {(
                  [
                    ["overview", "Overview"],
                    ["conversations", `Chats (${profile?.assignedConversations.length ?? 0})`],
                    ["activity", "Activity"],
                    ["performance", "Performance"],
                    ["permissions", "Permissions"],
                    ["schedule", "Schedule"],
                  ] as [ProfileTab, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTab(key)}
                    className={cn(
                      "whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer shrink-0",
                      tab === key
                        ? "bg-[#1FD19A]/15 text-[#1FD19A] border border-[#1FD19A]/30"
                        : "text-[#93A1B0] hover:bg-[#111A24] hover:text-[#EAF0F6] border border-transparent",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Scrollable Content */}
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-5">
            {loading && (
              <div className="py-12 text-center text-xs text-[#93A1B0]">
                Loading employee profile...
              </div>
            )}

            {error && (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
                {error}
              </div>
            )}

            {notice && (
              <div className="rounded-lg border border-[#1FD19A]/30 bg-[#1FD19A]/10 px-3.5 py-2.5 text-xs text-[#1FD19A]">
                {notice}
              </div>
            )}

            {!loading && emp && profile && (
              <>
                {tab === "overview" && (
                  <div className="space-y-5">
                    <div className="rounded-xl border border-[#1C2733] bg-[#0A0F14]/60 p-4 space-y-4">
                      <p className="text-xs font-semibold text-[#EAF0F6]">
                        Operational Details
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-[#93A1B0] mb-1.5">
                            Employee ID
                          </label>
                          <input
                            type="text"
                            value={employeeCode}
                            onChange={(e) => setEmployeeCode(e.target.value)}
                            className="h-9 w-full rounded-lg border border-[#1C2733] bg-[#0D141B] px-3 text-xs text-[#EAF0F6] font-mono focus:border-[#1FD19A] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#93A1B0] mb-1.5">
                            Department
                          </label>
                          <select
                            value={departmentId}
                            onChange={(e) => setDepartmentId(e.target.value)}
                            className="h-9 w-full rounded-lg border border-[#1C2733] bg-[#0D141B] px-3 text-xs text-[#EAF0F6] focus:border-[#1FD19A] focus:outline-none"
                          >
                            <option value="">No department</option>
                            {departments.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#93A1B0] mb-1.5">
                            Availability
                          </label>
                          <select
                            value={availability}
                            onChange={(e) =>
                              setAvailability(e.target.value as AgentAvailabilityStatus)
                            }
                            className="h-9 w-full rounded-lg border border-[#1C2733] bg-[#0D141B] px-3 text-xs text-[#EAF0F6] focus:border-[#1FD19A] focus:outline-none"
                          >
                            {AVAILABILITY_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#93A1B0] mb-1.5">
                            Max Active Chats
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={200}
                            value={maxActiveChats}
                            onChange={(e) => setMaxActiveChats(Number(e.target.value) || 1)}
                            className="h-9 w-full rounded-lg border border-[#1C2733] bg-[#0D141B] px-3 text-xs text-[#EAF0F6] tabular-nums focus:border-[#1FD19A] focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#1C2733] bg-[#0A0F14]/60 p-4 space-y-3">
                      <p className="text-xs font-semibold text-[#EAF0F6]">
                        Team Memberships
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {teams.map((t) => {
                          const active = selectedTeamIds.includes(t.id);
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() =>
                                setSelectedTeamIds((prev) =>
                                  prev.includes(t.id)
                                    ? prev.filter((id) => id !== t.id)
                                    : [...prev, t.id],
                                )
                              }
                              className={cn(
                                "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer",
                                active
                                  ? "border-[#1FD19A]/40 bg-[#1FD19A]/15 text-[#1FD19A]"
                                  : "border-[#1C2733] bg-[#0D141B] text-[#93A1B0] hover:text-[#EAF0F6]",
                              )}
                            >
                              {active && <Check className="h-3 w-3" />}
                              {t.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#1C2733] bg-[#0A0F14]/60 p-4 space-y-3">
                      <p className="text-xs font-semibold text-[#EAF0F6]">
                        WhatsApp Account Access
                      </p>
                      {waGrants.length === 0 ? (
                        <p className="text-xs text-[#93A1B0]">
                          No WhatsApp lines connected in this workspace yet.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {waGrants.map((grant) => (
                            <div
                              key={grant.accountId}
                              className="flex items-center justify-between gap-3 rounded-lg border border-[#1C2733] bg-[#0D141B] px-3.5 py-2.5"
                            >
                              <span className="truncate text-xs font-medium text-[#EAF0F6]">
                                {grant.accountLabel}
                              </span>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setWaGrants((prev) =>
                                      prev.map((g) =>
                                        g.accountId === grant.accountId
                                          ? { ...g, canSend: !g.canSend }
                                          : g,
                                      ),
                                    )
                                  }
                                  className={cn(
                                    "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer",
                                    grant.canSend
                                      ? "border-[#1FD19A]/40 bg-[#1FD19A]/15 text-[#1FD19A]"
                                      : "border-[#1C2733] bg-[#0A0F14] text-[#93A1B0]",
                                  )}
                                >
                                  {grant.canSend && <Check className="h-3 w-3" />}
                                  Send
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setWaGrants((prev) =>
                                      prev.map((g) =>
                                        g.accountId === grant.accountId
                                          ? { ...g, canManage: !g.canManage }
                                          : g,
                                      ),
                                    )
                                  }
                                  className={cn(
                                    "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer",
                                    grant.canManage
                                      ? "border-sky-500/40 bg-sky-500/15 text-sky-300"
                                      : "border-[#1C2733] bg-[#0A0F14] text-[#93A1B0]",
                                  )}
                                >
                                  {grant.canManage && <Check className="h-3 w-3" />}
                                  Manage
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {tab === "conversations" && (
                  <div className="space-y-2.5">
                    {profile.assignedConversations.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#1C2733] py-10 text-center text-xs text-[#93A1B0]">
                        No conversations currently assigned to {emp.name}.
                      </div>
                    ) : (
                      profile.assignedConversations.map((conv) => (
                        <div
                          key={conv.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-[#1C2733] bg-[#0A0F14] px-4 py-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#EAF0F6]">
                              {conv.name}
                            </p>
                            <p className="mt-0.5 truncate text-[11px] text-[#93A1B0]">
                              {conv.lastMessage || "No messages yet"}
                            </p>
                          </div>
                          <StatusBadge
                            label={conv.inboxStatus}
                            tone={conv.inboxStatus === "Closed" ? "neutral" : "success"}
                          />
                        </div>
                      ))
                    )}
                  </div>
                )}

                {tab === "activity" && (
                  <div className="space-y-2.5">
                    {profile.activityHistory.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#1C2733] py-10 text-center text-xs text-[#93A1B0]">
                        No recent audit activity recorded for this employee.
                      </div>
                    ) : (
                      profile.activityHistory.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-xl border border-[#1C2733] bg-[#0A0F14] px-4 py-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-[#EAF0F6]">
                              {item.title}
                            </span>
                            <StatusBadge label={item.badge} tone="info" />
                          </div>
                          <p className="mt-1 text-[11px] text-[#93A1B0]">{item.meta}</p>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {tab === "performance" && (
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      {
                        label: "Assigned Conversations",
                        value: String(profile.performance?.conversationsAssigned ?? 0),
                      },
                      {
                        label: "Resolved Conversations",
                        value: String(profile.performance?.conversationsResolved ?? 0),
                      },
                      {
                        label: "Active Workload",
                        value: `${emp.activeConversations} / ${emp.maxActiveChats}`,
                      },
                      {
                        label: "Tasks Completed",
                        value: String(profile.performance?.tasksCompleted ?? 0),
                      },
                      {
                        label: "First Response Time",
                        value:
                          profile.performance?.firstResponseTimeSec == null
                            ? "Unavailable"
                            : `${profile.performance.firstResponseTimeSec}s`,
                      },
                      {
                        label: "CSAT Score",
                        value:
                          profile.performance?.csatScore == null
                            ? "Unavailable"
                            : `${profile.performance.csatScore}%`,
                      },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-xl border border-[#1C2733] bg-[#0A0F14] p-4"
                      >
                        <p className="text-[11px] text-[#93A1B0]">{stat.label}</p>
                        <p className="mt-1.5 text-lg font-semibold text-[#EAF0F6] tabular-nums">
                          {stat.value}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {tab === "permissions" && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 rounded-xl border border-[#1C2733] bg-[#0A0F14] px-4 py-3">
                      <Shield className="h-4 w-4 text-[#1FD19A]" />
                      <span className="text-xs font-medium text-[#EAF0F6]">
                        Role: {emp.role.name} ({emp.role.permissions.length} permissions)
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {emp.role.permissions.map((perm) => (
                        <span
                          key={perm}
                          className="rounded-md border border-[#1C2733] bg-[#0A0F14] px-2.5 py-1 text-[11px] font-mono text-[#93A1B0]"
                        >
                          {perm}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {tab === "schedule" && schedule && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between text-xs text-[#93A1B0]">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-[#1FD19A]" />
                        Organization Timezone:{" "}
                        <strong className="text-[#EAF0F6]">{orgTimezone}</strong>
                      </span>
                    </div>
                    <div className="space-y-2">
                      {DAYS.map((day) => {
                        const row = schedule.weekly[day];
                        return (
                          <div
                            key={day}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1C2733] bg-[#0A0F14] px-3.5 py-2.5 text-xs"
                          >
                            <label className="inline-flex items-center gap-2 capitalize text-[#EAF0F6] w-28 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={row.enabled}
                                onChange={(e) =>
                                  setSchedule((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          weekly: {
                                            ...prev.weekly,
                                            [day]: { ...row, enabled: e.target.checked },
                                          },
                                        }
                                      : prev,
                                  )
                                }
                              />
                              {day}
                            </label>
                            <div className="flex items-center gap-2">
                              <input
                                type="time"
                                disabled={!row.enabled}
                                value={row.start}
                                onChange={(e) =>
                                  setSchedule((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          weekly: {
                                            ...prev.weekly,
                                            [day]: { ...row, start: e.target.value },
                                          },
                                        }
                                      : prev,
                                  )
                                }
                                className="rounded-md border border-[#1C2733] bg-[#0D141B] px-2.5 py-1 text-xs text-[#EAF0F6] disabled:opacity-40"
                              />
                              <span className="text-[#93A1B0]">to</span>
                              <input
                                type="time"
                                disabled={!row.enabled}
                                value={row.end}
                                onChange={(e) =>
                                  setSchedule((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          weekly: {
                                            ...prev.weekly,
                                            [day]: { ...row, end: e.target.value },
                                          },
                                        }
                                      : prev,
                                  )
                                }
                                className="rounded-md border border-[#1C2733] bg-[#0D141B] px-2.5 py-1 text-xs text-[#EAF0F6] disabled:opacity-40"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="space-y-2.5 pt-3 border-t border-[#1C2733]">
                      <p className="text-xs font-medium text-[#EAF0F6] inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-[#1FD19A]" />
                        Holidays & Time Off
                      </p>
                      <div className="flex gap-2">
                        <input
                          type="date"
                          value={newHolidayDate}
                          onChange={(e) => setNewHolidayDate(e.target.value)}
                          className="rounded-lg border border-[#1C2733] bg-[#0A0F14] px-2.5 py-1.5 text-xs text-[#EAF0F6]"
                        />
                        <input
                          type="text"
                          placeholder="Holiday / leave label"
                          value={newHolidayLabel}
                          onChange={(e) => setNewHolidayLabel(e.target.value)}
                          className="flex-1 rounded-lg border border-[#1C2733] bg-[#0A0F14] px-2.5 py-1.5 text-xs text-[#EAF0F6]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!newHolidayDate || !newHolidayLabel.trim()) return;
                            setHolidays((prev) => [
                              ...prev,
                              {
                                id: `${Date.now()}`,
                                date: newHolidayDate,
                                label: newHolidayLabel.trim(),
                              },
                            ]);
                            setNewHolidayDate("");
                            setNewHolidayLabel("");
                          }}
                          className="rounded-lg border border-[#1C2733] bg-[#111A24] px-2.5 py-1.5 text-xs text-[#EAF0F6] hover:border-[#1FD19A]/50 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {holidays.map((h) => (
                        <div
                          key={h.id}
                          className="flex items-center justify-between rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3 py-2 text-xs"
                        >
                          <span className="text-[#EAF0F6]">
                            {h.date} · {h.label}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setHolidays((prev) => prev.filter((item) => item.id !== h.id))
                            }
                            className="text-red-400 hover:text-red-300 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Sticky Footer */}
          <div className="flex items-center justify-between border-t border-[#1C2733] bg-[#0A0F14]/90 px-6 py-3.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#1C2733] bg-[#0D141B] px-3.5 py-2 text-xs font-medium text-[#93A1B0] hover:text-[#EAF0F6] cursor-pointer"
            >
              Close
            </button>
            {!loading && emp && (tab === "overview" || tab === "schedule") && (
              <button
                type="button"
                disabled={saving}
                onClick={tab === "overview" ? handleSaveOverview : handleSaveSchedule}
                className="rounded-lg bg-[#1FD19A] px-4 py-2 text-xs font-semibold text-[#062118] hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {saving
                  ? "Saving..."
                  : tab === "overview"
                    ? "Save Profile"
                    : "Save Schedule"}
              </button>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
