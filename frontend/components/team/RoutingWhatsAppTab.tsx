"use client";

import { useEffect, useState } from "react";
import type {
  ConversationAssignmentHistoryItem,
  CrmConversation,
  TeamEmployeeRecord,
  TeamSummary,
} from "@whatsapp-crm/shared";
import { ArrowRightLeft, History, ShieldAlert } from "lucide-react";
import { StatusBadge } from "@/components/shared/CrmPrimitives";
import { teamApi } from "@/lib/team-api";

export function RoutingWhatsAppTab({
  employees,
  teams,
  onReload,
}: {
  employees: TeamEmployeeRecord[];
  teams: TeamSummary[];
  onReload: () => Promise<void>;
}) {
  const [conversations, setConversations] = useState<CrmConversation[]>([]);
  const [history, setHistory] = useState<ConversationAssignmentHistoryItem[]>([]);
  const [conversationId, setConversationId] = useState("");
  const [mode, setMode] = useState<"manual" | "auto" | "round_robin" | "transfer">("manual");
  const [targetUserId, setTargetUserId] = useState("");
  const [targetTeamId, setTargetTeamId] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadRouting = async () => {
    try {
      const [convs, hist] = await Promise.all([
        teamApi.listConversations(),
        teamApi.listAssignmentHistory(),
      ]);
      setConversations(convs);
      setHistory(hist);
      setConversationId((prev) => prev || convs[0]?.id || "");
    } catch {
      // non-fatal
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([teamApi.listConversations(), teamApi.listAssignmentHistory()])
      .then(([convs, hist]) => {
        if (!active) return;
        setConversations(convs);
        setHistory(hist);
        setConversationId((prev) => prev || convs[0]?.id || "");
      })
      .catch(() => {
        // non-fatal
      });
    return () => {
      active = false;
    };
  }, []);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!conversationId) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await teamApi.assignConversation({
        conversationId,
        mode,
        ...(targetUserId ? { targetUserId } : {}),
        ...(targetTeamId ? { targetTeamId } : {}),
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      setNotice(`Conversation assigned to ${res.assignedTo}.`);
      setReason("");
      await Promise.all([loadRouting(), onReload()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to assign conversation");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <div className="rounded-xl border border-[#1C2733] bg-[#0D141B] p-4 space-y-4">
        <div className="flex items-center gap-2">
          <ArrowRightLeft className="h-4 w-4 text-[#1FD19A]" />
          <h2 className="text-sm font-semibold text-[#EAF0F6]">
            Conversation Routing & Assignment
          </h2>
        </div>

        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
            {notice}
          </div>
        )}

        <form onSubmit={handleAssign} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[#93A1B0] mb-1">
              Conversation
            </label>
            <select
              value={conversationId}
              onChange={(e) => setConversationId(e.target.value)}
              className="w-full rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6]"
            >
              {conversations.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.assignedTo})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#93A1B0] mb-1">
              Routing Mode
            </label>
            <select
              value={mode}
              onChange={(e) =>
                setMode(
                  e.target.value as "manual" | "auto" | "round_robin" | "transfer",
                )
              }
              className="w-full rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6]"
            >
              <option value="manual">Manual Agent Assignment</option>
              <option value="round_robin">Round-Robin Team Distribution</option>
              <option value="auto">Auto (Least Loaded Online Agent)</option>
              <option value="transfer">Supervisor Transfer</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#93A1B0] mb-1">
              Team Scope
            </label>
            <select
              value={targetTeamId}
              onChange={(e) => setTargetTeamId(e.target.value)}
              className="w-full rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6]"
            >
              <option value="">All workspace teams</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          {(mode === "manual" || mode === "transfer") && (
            <div>
              <label className="block text-xs font-medium text-[#93A1B0] mb-1">
                Target Agent
              </label>
              <select
                required
                value={targetUserId}
                onChange={(e) => setTargetUserId(e.target.value)}
                className="w-full rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6]"
              >
                <option value="">Select agent...</option>
                {employees
                  .filter((e) => e.status === "active")
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} ({e.availability} · {e.activeConversations}/{e.maxActiveChats})
                    </option>
                  ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#93A1B0] mb-1">
              Reason / Note
            </label>
            <input
              type="text"
              placeholder="e.g. Escalated to VIP support"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3 py-2 text-xs text-[#EAF0F6]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !conversationId}
            className="w-full rounded-lg bg-[#1FD19A] px-4 py-2 text-xs font-semibold text-[#062118] hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            {submitting ? "Assigning..." : "Execute Assignment"}
          </button>
        </form>
      </div>

      <div className="lg:col-span-2 space-y-5">
        <div className="rounded-xl border border-[#1C2733] bg-[#0D141B] p-4 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#1FD19A]" />
            <h2 className="text-sm font-semibold text-[#EAF0F6]">
              Supervisor Capacity & Availability Monitor
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {employees.map((emp) => {
              const pct = Math.min(
                100,
                Math.round((emp.activeConversations / Math.max(1, emp.maxActiveChats)) * 100),
              );
              return (
                <div
                  key={emp.id}
                  className="rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3 py-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-medium text-[#EAF0F6]">
                      {emp.name}
                    </span>
                    <StatusBadge
                      label={emp.availability.replace("_", " ")}
                      tone={
                        emp.availability === "online"
                          ? "success"
                          : emp.availability === "away" || emp.availability === "busy"
                            ? "warning"
                            : "neutral"
                      }
                      dot
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#93A1B0] tabular-nums">
                    <span>
                      Workload: {emp.activeConversations} / {emp.maxActiveChats} chats
                    </span>
                    <span>{emp.unreadMessages} unread</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#1C2733] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#1FD19A]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-[#1C2733] bg-[#0D141B] p-4 space-y-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#1FD19A]" />
            <h2 className="text-sm font-semibold text-[#EAF0F6]">
              Assignment & Transfer History
            </h2>
          </div>
          {history.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#93A1B0]">
              No conversation assignments recorded in this session yet.
            </p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1C2733] bg-[#0A0F14] px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-medium text-[#EAF0F6]">{item.contactName}</span>{" "}
                    <span className="text-[#93A1B0]">
                      → {item.toUserName ?? "Agent"}
                      {item.toTeamName ? ` (${item.toTeamName})` : ""}
                    </span>
                    <p className="text-[11px] text-[#64748B]">{item.reason}</p>
                  </div>
                  <StatusBadge label={item.mode.replace("_", " ")} tone="info" />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
