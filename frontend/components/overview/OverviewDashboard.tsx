"use client";

import * as React from "react";
import {
  Calendar,
  Download,
  RefreshCw,
  SlidersHorizontal,
  Smartphone,
  Wifi,
} from "lucide-react";
import type {
  DashboardOverviewResponse,
  DashboardRangePreset,
  DashboardScope,
} from "@whatsapp-crm/shared";
import { AppShell } from "@/components/crm/AppShell";
import { DashboardKpiGrid } from "@/components/overview/DashboardKpiGrid";
import { ConversationsOverTimeChart } from "@/components/overview/ConversationsOverTimeChart";
import { MessagingFunnelCard } from "@/components/overview/MessagingFunnelCard";
import { PipelineStageChart } from "@/components/overview/PipelineStageChart";
import { InboundVolumeHeatmap } from "@/components/overview/InboundVolumeHeatmap";
import { ConnectionHealthCard } from "@/components/overview/ConnectionHealthCard";
import { TeamPerformanceCard } from "@/components/overview/TeamPerformanceCard";
import { FollowUpOverviewCard } from "@/components/overview/FollowUpOverviewCard";
import { RecentActivityCard } from "@/components/overview/RecentActivityCard";
import { RecentConversationsTable } from "@/components/overview/RecentConversationsTable";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  fetchDashboardOverview,
  toggleDashboardTask,
} from "@/lib/dashboard-api";
import { getWhatsAppSocket } from "@/lib/socket";
import type {
  ConversationRow,
  HeatmapCell,
  VolumePoint,
} from "@/lib/overview-dashboard-data";
import { cn } from "@/lib/utils";

const DATE_RANGE_LABELS: Record<DashboardRangePreset, string> = {
  today: "Today",
  yesterday: "Yesterday",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "90d": "Last 90 days",
  this_month: "This month",
  prev_month: "Previous month",
  custom: "Custom range",
};

type WidgetKey =
  | "kpis"
  | "analytics"
  | "pipeline"
  | "operations"
  | "followUps"
  | "conversations";

const DEFAULT_WIDGETS: Record<WidgetKey, boolean> = {
  kpis: true,
  analytics: true,
  pipeline: true,
  operations: true,
  followUps: true,
  conversations: true,
};

const WIDGET_LABELS: Record<WidgetKey, string> = {
  kpis: "KPI overview",
  analytics: "Conversations & messaging funnel",
  pipeline: "Pipeline & activity heatmap",
  operations: "WhatsApp health & team performance",
  followUps: "Follow-ups & recent CRM activity",
  conversations: "Recent conversations table",
};

const WIDGET_PREFS_KEY = "crm_dashboard_widgets_v1";

export function OverviewDashboard() {
  const [dateRange, setDateRange] = React.useState<DashboardRangePreset>("30d");
  const [customFrom, setCustomFrom] = React.useState("");
  const [customTo, setCustomTo] = React.useState("");
  const [accountId, setAccountId] = React.useState<string | null>(null);
  const [scope, setScope] = React.useState<DashboardScope>("org");
  const [searchQuery, setSearchQuery] = React.useState("");

  const [data, setData] = React.useState<DashboardOverviewResponse | null>(null);
  const [settledKey, setSettledKey] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [refreshTick, setRefreshTick] = React.useState(0);

  const requestKey = `${dateRange}:${customFrom}:${customTo}:${accountId ?? "all"}:${scope}:${refreshTick}`;
  const loading =
    !(dateRange === "custom" && (!customFrom || !customTo)) &&
    settledKey !== requestKey;

  const [widgets, setWidgets] = React.useState<Record<WidgetKey, boolean>>(() => {
    if (typeof window === "undefined") return DEFAULT_WIDGETS;
    try {
      const saved = window.localStorage.getItem(WIDGET_PREFS_KEY);
      if (saved) {
        return { ...DEFAULT_WIDGETS, ...(JSON.parse(saved) as Partial<Record<WidgetKey, boolean>>) };
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_WIDGETS;
  });

  const updateWidgets = (next: Record<WidgetKey, boolean>) => {
    setWidgets(next);
    try {
      window.localStorage.setItem(WIDGET_PREFS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  React.useEffect(() => {
    if (dateRange === "custom" && (!customFrom || !customTo)) {
      return;
    }

    const controller = new AbortController();

    fetchDashboardOverview(
      {
        range: dateRange,
        ...(dateRange === "custom" ? { from: customFrom, to: customTo } : {}),
        ...(accountId ? { accountId } : {}),
        scope,
      },
      controller.signal,
    )
      .then((res) => {
        setData(res);
        setError(null);
        setSettledKey(requestKey);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error ? err.message : "Failed to load dashboard data",
        );
        setSettledKey(requestKey);
      });

    return () => controller.abort();
  }, [dateRange, customFrom, customTo, accountId, scope, requestKey]);

  // Real-time Socket.IO dashboard refresh (debounced)
  React.useEffect(() => {
    const socket = getWhatsAppSocket();
    if (!socket) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setRefreshTick((t) => t + 1), 1200);
    };

    socket.on("whatsapp:message:new", scheduleRefresh);
    socket.on("whatsapp:connection:update", scheduleRefresh);
    socket.on("whatsapp:chat:updated", scheduleRefresh);

    return () => {
      if (timer) clearTimeout(timer);
      socket.off("whatsapp:message:new", scheduleRefresh);
      socket.off("whatsapp:connection:update", scheduleRefresh);
      socket.off("whatsapp:chat:updated", scheduleRefresh);
    };
  }, []);

  const handleToggleTask = async (taskId: string, completed: boolean) => {
    if (!data) return;
    const previous = data.followUps;
    setData({
      ...data,
      followUps: data.followUps.map((f) =>
        f.id === taskId
          ? { ...f, completed, status: completed ? "completed" : "upcoming" }
          : f,
      ),
    });
    try {
      await toggleDashboardTask(taskId, completed);
      setRefreshTick((t) => t + 1);
    } catch {
      setData({ ...data, followUps: previous });
    }
  };

  const volumePoints: VolumePoint[] = React.useMemo(
    () =>
      (data?.volumeSeries ?? []).map((p) => ({
        date: p.label,
        inbound: p.inbound,
        replies: p.outbound,
      })),
    [data?.volumeSeries],
  );

  const heatmapCells: HeatmapCell[] = React.useMemo(() => {
    const matrix = data?.heatmap;
    if (!matrix || matrix.length !== 7) return [];
    const cells: HeatmapCell[] = [];
    // Backend matrix is Mon(0)..Sun(6); InboundVolumeHeatmap expects day 0=Sun..6=Sat
    for (let monIdx = 0; monIdx < 7; monIdx++) {
      const sunIdx = ((monIdx + 1) % 7) as HeatmapCell["day"];
      const row = matrix[monIdx] ?? [];
      for (let hour = 0; hour < 24; hour++) {
        cells.push({ day: sunIdx, hour, count: row[hour] ?? 0 });
      }
    }
    return cells;
  }, [data?.heatmap]);

  const conversationRows: ConversationRow[] = React.useMemo(
    () =>
      (data?.recentConversations ?? []).map((c) => ({
        id: c.id,
        contact: c.contactName,
        phone: c.phone,
        stage: c.stage,
        assignee: c.assignee,
        lastMessageAt: c.lastMessageAt
          ? new Date(c.lastMessageAt).toLocaleString()
          : "—",
        responseTimeSec: 0,
        status: c.status === "Closed" ? "Resolved" : c.status,
      })),
    [data?.recentConversations],
  );

  const handleExport = (format: "csv" | "pdf") => {
    if (format === "pdf") {
      window.print();
      return;
    }
    const header = [
      "Contact",
      "Phone",
      "Stage",
      "Assignee",
      "Account",
      "Last message",
      "Status",
    ].join(",");
    const lines = (data?.recentConversations ?? []).map((c) =>
      [
        `"${c.contactName.replace(/"/g, '""')}"`,
        `"${c.phone}"`,
        `"${c.stage}"`,
        `"${c.assignee}"`,
        `"${c.accountName}"`,
        `"${c.lastMessageAt}"`,
        `"${c.status}"`,
      ].join(","),
    );
    const blob = new Blob([[header, ...lines].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `crm-dashboard-${data?.meta.range ?? dateRange}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const connectedAccountsCount = (data?.accounts ?? []).filter(
    (a) => a.status === "CONNECTED",
  ).length;
  const totalAccountsCount = data?.accounts.length ?? 0;

  return (
    <AppShell
      searchPlaceholder="Search conversations, contacts, or tickets..."
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
    >
      <div className="space-y-5 bg-[#080D19] text-[#F1F5F9]">
        {/* Welcome & Operational Control Bar */}
        <header className="flex flex-col gap-4 rounded-2xl border border-[#26364B] bg-[#111C2D] p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-[#F1F5F9]">
                Welcome back
              </h1>
              {data?.meta.workspaceName && (
                <span className="rounded-lg border border-[#26364B] bg-[#0B1222] px-2 py-0.5 text-[11px] font-medium text-[#22D3EE]">
                  {data.meta.workspaceName}
                </span>
              )}
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-medium",
                  connectedAccountsCount > 0
                    ? "border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]"
                    : "border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#F59E0B]",
                )}
              >
                <Wifi className="h-3 w-3" />
                {totalAccountsCount > 0
                  ? `${connectedAccountsCount}/${totalAccountsCount} WhatsApp live`
                  : "WhatsApp ready"}
              </span>
            </div>
            <p className="text-xs text-[#94A3B8]">
              {data
                ? `${data.meta.from} to ${data.meta.to} · ${data.kpis.team.onlineAgents} agents online · ${data.meta.roleName} (${data.meta.scope === "mine" ? "My workspace" : "Organization"})`
                : "WhatsApp sales, messaging, pipeline, and team performance across your workspace."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Multi-account selector */}
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Filter by WhatsApp account"
                className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[#26364B] bg-[#0B1222] px-3 text-xs font-medium text-[#F1F5F9] hover:bg-[#16243A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06D6B0]"
              >
                <Smartphone className="h-3.5 w-3.5 text-[#06D6B0]" />
                <span>
                  {accountId
                    ? data?.accounts.find((a) => a.id === accountId)?.name ??
                      "Selected line"
                    : "All WhatsApp lines"}
                </span>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="border-[#26364B] bg-[#111C2D] text-[#F1F5F9]"
              >
                <DropdownMenuItem onClick={() => setAccountId(null)}>
                  All WhatsApp lines
                </DropdownMenuItem>
                {(data?.accounts ?? []).map((acc) => (
                  <DropdownMenuItem
                    key={acc.id}
                    onClick={() => setAccountId(acc.id)}
                  >
                    {acc.name} {acc.phoneNumber ? `(+${acc.phoneNumber})` : ""}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Date range selector */}
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Select date range"
                className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[#26364B] bg-[#0B1222] px-3 text-xs font-medium text-[#F1F5F9] hover:bg-[#16243A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06D6B0]"
              >
                <Calendar className="h-3.5 w-3.5 text-[#94A3B8]" />
                <span>{DATE_RANGE_LABELS[dateRange]}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="border-[#26364B] bg-[#111C2D] text-[#F1F5F9]"
              >
                {(Object.keys(DATE_RANGE_LABELS) as DashboardRangePreset[]).map(
                  (preset) => (
                    <DropdownMenuItem
                      key={preset}
                      onClick={() => setDateRange(preset)}
                    >
                      {DATE_RANGE_LABELS[preset]}
                    </DropdownMenuItem>
                  ),
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            {dateRange === "custom" && (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  aria-label="Start date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="h-8 rounded-xl border border-[#26364B] bg-[#0B1222] px-2 text-xs text-[#F1F5F9]"
                />
                <span className="text-xs text-[#94A3B8]">–</span>
                <input
                  type="date"
                  aria-label="End date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="h-8 rounded-xl border border-[#26364B] bg-[#0B1222] px-2 text-xs text-[#F1F5F9]"
                />
              </div>
            )}

            {/* Scope toggle */}
            <button
              type="button"
              onClick={() => setScope((s) => (s === "org" ? "mine" : "org"))}
              className="inline-flex h-8 items-center rounded-xl border border-[#26364B] bg-[#0B1222] px-2.5 text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9]"
            >
              {scope === "org" ? "Org view" : "My view"}
            </button>

            {/* Customize widgets */}
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Customize dashboard widgets"
                className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[#26364B] bg-[#0B1222] px-2.5 text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9]"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Widgets</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-60 border-[#26364B] bg-[#111C2D] text-[#F1F5F9]"
              >
                {(Object.keys(WIDGET_LABELS) as WidgetKey[]).map((key) => (
                  <DropdownMenuItem
                    key={key}
                    onClick={() =>
                      updateWidgets({ ...widgets, [key]: !widgets[key] })
                    }
                    className="flex items-center justify-between"
                  >
                    <span>{WIDGET_LABELS[key]}</span>
                    <span className="text-[11px] text-[#06D6B0]">
                      {widgets[key] ? "Shown" : "Hidden"}
                    </span>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuItem
                  onClick={() => updateWidgets(DEFAULT_WIDGETS)}
                  className="border-t border-[#26364B] text-[#22D3EE]"
                >
                  Restore defaults
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <button
              type="button"
              aria-label="Refresh dashboard"
              onClick={() => setRefreshTick((t) => t + 1)}
              className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[#26364B] bg-[#0B1222] px-2.5 text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9]"
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", loading && "animate-spin")}
              />
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Export report"
                className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[#26364B] bg-[#0B1222] px-3 text-xs font-medium text-[#F1F5F9] hover:bg-[#16243A]"
              >
                <Download className="h-3.5 w-3.5 text-[#94A3B8]" />
                <span>Export</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="border-[#26364B] bg-[#111C2D] text-[#F1F5F9]"
              >
                <DropdownMenuItem onClick={() => handleExport("csv")}>
                  Export as CSV
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleExport("pdf")}>
                  Print / Save PDF
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {error && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-[#F43F5E]/40 bg-[#F43F5E]/10 px-4 py-3 text-xs text-[#F43F5E]"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setRefreshTick((t) => t + 1)}
              className="rounded-lg border border-[#F43F5E]/40 px-2.5 py-1 font-medium hover:bg-[#F43F5E]/20"
            >
              Retry
            </button>
          </div>
        )}

        {widgets.kpis && (
          <DashboardKpiGrid
            kpis={data?.kpis ?? null}
            volumeSeries={data?.volumeSeries ?? []}
            loading={loading}
          />
        )}

        {widgets.analytics && (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <ConversationsOverTimeChart
              data={volumePoints}
              defaultRange={
                dateRange === "7d" ? "7d" : dateRange === "90d" ? "90d" : "30d"
              }
            />
            <MessagingFunnelCard funnel={data?.messagingFunnel ?? null} />
          </div>
        )}

        {widgets.pipeline && (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <PipelineStageChart
              stages={data?.pipelineByStage ?? []}
              sources={data?.leadSources ?? []}
            />
            <InboundVolumeHeatmap data={heatmapCells} />
          </div>
        )}

        {widgets.operations && (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <ConnectionHealthCard
              accounts={data?.accounts ?? []}
              selectedAccountId={accountId}
              onSelectAccount={setAccountId}
            />
            <TeamPerformanceCard members={data?.teamPerformance ?? []} />
          </div>
        )}

        {widgets.followUps && (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <FollowUpOverviewCard
              followUps={data?.followUps ?? []}
              onToggleTask={handleToggleTask}
            />
            <RecentActivityCard activities={data?.recentActivity ?? []} />
          </div>
        )}

        {widgets.conversations && (
          <RecentConversationsTable
            key={data?.meta.generatedAt ?? "loading"}
            initialRows={conversationRows}
            globalSearch={searchQuery}
          />
        )}
      </div>
    </AppShell>
  );
}
