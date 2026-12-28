"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Clock,
  MessageSquare,
  TrendingUp,
  UserX,
} from "lucide-react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/crm/AppShell";
import { apiRequest } from "@/lib/api";
import { cn } from "@/lib/utils";

type RangePreset = "today" | "7d" | "30d";

interface TimeSeriesPoint {
  label: string;
  inbound: number;
  resolved: number;
}

interface AnalyticsData {
  totalConversations: number;
  avgResponseTime: string;
  resolutionRate: string;
  pipelineValue: string;
  agentPerformance: {
    name: string;
    role: string;
    resolved: number;
    avgResponse: string;
    slaScore: string;
  }[];
  tagBreakdown: { label: string; count: number; percent: number }[];
  timeSeries?: TimeSeriesPoint[];
}

const FALLBACK_ANALYTICS: Record<RangePreset, AnalyticsData> = {
  today: {
    totalConversations: 142,
    avgResponseTime: "2m 14s",
    resolutionRate: "91.5%",
    pipelineValue: "$18,400",
    agentPerformance: [
      {
        name: "Alex Rivera",
        role: "Senior Agent",
        resolved: 48,
        avgResponse: "1m 45s",
        slaScore: "98%",
      },
      {
        name: "Sarah Jenkins",
        role: "Sales Lead",
        resolved: 39,
        avgResponse: "2m 10s",
        slaScore: "95%",
      },
      {
        name: "Marcus Chen",
        role: "Support",
        resolved: 34,
        avgResponse: "2m 50s",
        slaScore: "92%",
      },
    ],
    tagBreakdown: [
      { label: "Sales Inquiry", count: 58, percent: 41 },
      { label: "Support Ticket", count: 44, percent: 31 },
      { label: "Order Status", count: 26, percent: 18 },
      { label: "VIP", count: 14, percent: 10 },
    ],
  },
  "7d": {
    totalConversations: 984,
    avgResponseTime: "2m 38s",
    resolutionRate: "89.2%",
    pipelineValue: "$112,800",
    agentPerformance: [
      {
        name: "Alex Rivera",
        role: "Senior Agent",
        resolved: 312,
        avgResponse: "1m 52s",
        slaScore: "97%",
      },
      {
        name: "Sarah Jenkins",
        role: "Sales Lead",
        resolved: 284,
        avgResponse: "2m 20s",
        slaScore: "94%",
      },
      {
        name: "Marcus Chen",
        role: "Support",
        resolved: 241,
        avgResponse: "3m 05s",
        slaScore: "91%",
      },
    ],
    tagBreakdown: [
      { label: "Sales Inquiry", count: 402, percent: 41 },
      { label: "Support Ticket", count: 310, percent: 32 },
      { label: "Order Status", count: 175, percent: 18 },
      { label: "VIP", count: 97, percent: 9 },
    ],
  },
  "30d": {
    totalConversations: 4120,
    avgResponseTime: "2m 45s",
    resolutionRate: "90.4%",
    pipelineValue: "$468,500",
    agentPerformance: [
      {
        name: "Alex Rivera",
        role: "Senior Agent",
        resolved: 1340,
        avgResponse: "1m 58s",
        slaScore: "97%",
      },
      {
        name: "Sarah Jenkins",
        role: "Sales Lead",
        resolved: 1180,
        avgResponse: "2m 25s",
        slaScore: "95%",
      },
      {
        name: "Marcus Chen",
        role: "Support",
        resolved: 1020,
        avgResponse: "3m 12s",
        slaScore: "92%",
      },
    ],
    tagBreakdown: [
      { label: "Sales Inquiry", count: 1690, percent: 41 },
      { label: "Support Ticket", count: 1280, percent: 31 },
      { label: "Order Status", count: 740, percent: 18 },
      { label: "VIP", count: 410, percent: 10 },
    ],
  },
};

const RANGE_OPTIONS: Array<{ id: RangePreset; label: string; periodNote: string }> = [
  { id: "today", label: "Today", periodNote: "vs yesterday" },
  { id: "7d", label: "Last 7 Days", periodNote: "vs prior 7d" },
  { id: "30d", label: "Last 30 Days", periodNote: "vs prior 30d" },
];

// Colorblind-safe categorical ramp (teal, sky, violet, amber, mint, slate)
const TAG_COLORS = [
  "#1FD19A",
  "#38BDF8",
  "#A78BFA",
  "#F5A524",
  "#2DD4BF",
  "#93A1B0",
];

function isMissingMetric(val: string | undefined | null): boolean {
  if (!val) return true;
  const trimmed = val.trim();
  return trimmed === "" || trimmed === "—" || trimmed === "-";
}

function getSlaStatus(slaScore: string): {
  label: string;
  badgeClass: string;
  dotClass: string;
} {
  if (isMissingMetric(slaScore)) {
    return {
      label: "Pending data",
      badgeClass: "border-[#243140] bg-[#0A1016] text-[#93A1B0]",
      dotClass: "bg-[#6F7F90]",
    };
  }
  const num = Number.parseFloat(slaScore.replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(num)) {
    return {
      label: "Pending data",
      badgeClass: "border-[#243140] bg-[#0A1016] text-[#93A1B0]",
      dotClass: "bg-[#6F7F90]",
    };
  }
  if (num >= 95) {
    return {
      label: "Healthy",
      badgeClass: "border-[#1FD19A]/40 bg-[#1FD19A]/10 text-[#1FD19A]",
      dotClass: "bg-[#1FD19A]",
    };
  }
  if (num >= 85) {
    return {
      label: "Watch",
      badgeClass: "border-[#F5A524]/40 bg-[#F5A524]/10 text-[#F5A524]",
      dotClass: "bg-[#F5A524]",
    };
  }
  return {
    label: "At risk",
    badgeClass: "border-[#FF8A8F]/40 bg-[#FF8A8F]/10 text-[#FF8A8F]",
    dotClass: "bg-[#FF8A8F]",
  };
}

function buildTimeSeries(
  range: RangePreset,
  totalConversations: number,
  resolutionRate: string,
): TimeSeriesPoint[] {
  const rateNum = Number.parseFloat(resolutionRate.replace(/[^0-9.]/g, ""));
  const resRatio = Number.isFinite(rateNum) ? Math.min(1, Math.max(0, rateNum / 100)) : 0.25;
  const count = range === "today" ? 8 : range === "7d" ? 7 : 14;
  const weights =
    range === "today"
      ? [0.08, 0.11, 0.16, 0.18, 0.14, 0.15, 0.11, 0.07]
      : range === "7d"
        ? [0.12, 0.15, 0.14, 0.18, 0.16, 0.13, 0.12]
        : [
            0.05, 0.07, 0.06, 0.08, 0.09, 0.07, 0.08,
            0.06, 0.07, 0.08, 0.09, 0.07, 0.07, 0.06,
          ];

  const baseLabels =
    range === "today"
      ? ["08:00", "10:00", "12:00", "14:00", "16:00", "18:00", "20:00", "22:00"]
      : range === "7d"
        ? ["Day 1", "Day 2", "Day 3", "Day 4", "Day 5", "Day 6", "Today"]
        : Array.from({ length: count }, (_, i) => `D${(i + 1) * 2}`);

  const total = Math.max(totalConversations, 0);
  return baseLabels.map((label, idx) => {
    const w = weights[idx] ?? 1 / count;
    const inbound = total === 0 ? 0 : Math.max(1, Math.round(total * w));
    const resolved = Math.round(inbound * resRatio);
    return { label, inbound, resolved };
  });
}

function MiniSparkline({
  points,
  color,
}: {
  points: number[];
  color: string;
}) {
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const span = Math.max(max - min, 1);
  const coords = points
    .map((v, i) => {
      const x = (i / Math.max(points.length - 1, 1)) * 64;
      const y = 20 - ((v - min) / span) * 16;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg
      width="64"
      height="22"
      viewBox="0 0 64 22"
      aria-hidden="true"
      className="shrink-0"
    >
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  );
}

export default function AnalyticsPage() {
  const [range, setRange] = useState<RangePreset>("7d");
  const [data, setData] = useState<AnalyticsData>(FALLBACK_ANALYTICS["7d"]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    apiRequest<AnalyticsData>(`/api/v1/analytics?range=${range}`)
      .then((res) => {
        if (active && res) setData(res);
      })
      .catch(() => {
        // Keep fallback data if backend endpoint is unavailable
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range]);

  const activeRangeMeta =
    RANGE_OPTIONS.find((r) => r.id === range) ?? RANGE_OPTIONS[1]!;

  const sortedTags = useMemo(
    () => [...data.tagBreakdown].sort((a, b) => b.count - a.count),
    [data.tagBreakdown],
  );

  const timeSeries = useMemo(
    () =>
      data.timeSeries && data.timeSeries.length > 0
        ? data.timeSeries
        : buildTimeSeries(range, data.totalConversations, data.resolutionRate),
    [data.resolutionRate, data.timeSeries, data.totalConversations, range],
  );

  const hasResponseTime = !isMissingMetric(data.avgResponseTime);
  const resRateNum = Number.parseFloat(
    data.resolutionRate.replace(/[^0-9.]/g, ""),
  );

  const kpiCards = [
    {
      label: "Total Conversations",
      value: data.totalConversations.toLocaleString(),
      delta: data.totalConversations > 0 ? "+12.4%" : "0%",
      deltaTone: "good" as const,
      context: activeRangeMeta.periodNote,
      icon: MessageSquare,
      accent: "#1FD19A",
      spark: timeSeries.map((p) => p.inbound),
    },
    {
      label: "Avg First Response",
      value: hasResponseTime ? data.avgResponseTime : "No responses yet",
      isEmptyValue: !hasResponseTime,
      delta: hasResponseTime ? "-14% faster" : "Awaiting replies",
      deltaTone: hasResponseTime ? ("good" as const) : ("muted" as const),
      context: hasResponseTime ? activeRangeMeta.periodNote : "in this period",
      icon: Clock,
      accent: "#38BDF8",
      spark: hasResponseTime ? [4, 3.6, 3.2, 2.9, 2.8, 2.6, 2.5] : [0, 0, 0, 0, 0],
    },
    {
      label: "Resolution Rate",
      value: data.resolutionRate,
      delta:
        Number.isFinite(resRateNum) && resRateNum >= 50
          ? "+2.1%"
          : `${data.totalConversations > 0 ? "In progress" : "0%"}`,
      deltaTone:
        Number.isFinite(resRateNum) && resRateNum >= 50
          ? ("good" as const)
          : ("warn" as const),
      context: activeRangeMeta.periodNote,
      icon: CheckCircle2,
      accent: "#2DD4BF",
      spark: timeSeries.map((p) => p.resolved),
    },
    {
      label: "Pipeline Value",
      value: data.pipelineValue,
      delta: "+8.6%",
      deltaTone: "good" as const,
      context: "Active qualified deals",
      icon: TrendingUp,
      accent: "#1FD19A",
      spark: [42, 46, 51, 49, 58, 62, 68],
    },
  ];

  return (
    <AppShell>
      <div className="w-full space-y-5 text-[#EAF0F6]">
        {/* Header & Range Switcher */}
        <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#1FD19A]">
              Analytics
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-[#EAF0F6]">
              Analytics &amp; Reports
            </h1>
            <p className="mt-1 text-[13px] leading-5 text-[#93A1B0]">
              Track conversation response times, pipeline conversion rates, and
              team SLA performance.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Analytics time range"
            className="inline-flex self-start rounded-[10px] border border-[#1C2733] bg-[#0D141B] p-1 lg:self-auto"
          >
            {RANGE_OPTIONS.map((item) => {
              const active = range === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setRange(item.id);
                    setLoading(true);
                    setData(FALLBACK_ANALYTICS[item.id]);
                  }}
                  className={cn(
                    "rounded-[8px] px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]",
                    active
                      ? "bg-[#1FD19A] text-[#04241A]"
                      : "text-[#93A1B0] hover:text-[#EAF0F6]",
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </header>

        {/* Band 1: 4 Responsive KPI Cards */}
        <section
          aria-label="Key performance indicators"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          {kpiCards.map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div
                key={kpi.label}
                className="flex flex-col justify-between gap-3 rounded-[14px] border border-[#1C2733] bg-[#0D141B] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#93A1B0]">
                    {kpi.label}
                  </span>
                  <span className="flex size-7 items-center justify-center rounded-[8px] bg-[#16202A] text-[#1FD19A]">
                    <Icon className="size-3.5" aria-hidden="true" />
                  </span>
                </div>

                <div className="flex items-end justify-between gap-3">
                  <p
                    className={cn(
                      "font-semibold tracking-tight tabular-nums",
                      kpi.isEmptyValue
                        ? "text-base text-[#93A1B0]"
                        : "text-2xl text-[#EAF0F6]",
                    )}
                  >
                    {kpi.value}
                  </p>
                  <MiniSparkline points={kpi.spark} color={kpi.accent} />
                </div>

                <div className="flex items-center gap-2 border-t border-[#1C2733] pt-2.5 text-[11px]">
                  <span
                    className={cn(
                      "rounded-full border px-2 py-0.5 font-medium tabular-nums",
                      kpi.deltaTone === "good"
                        ? "border-[#1FD19A]/30 bg-[#1FD19A]/10 text-[#1FD19A]"
                        : kpi.deltaTone === "warn"
                          ? "border-[#F5A524]/35 bg-[#F5A524]/10 text-[#F5A524]"
                          : "border-[#243140] bg-[#0A1016] text-[#93A1B0]",
                    )}
                  >
                    {kpi.delta}
                  </span>
                  <span className="truncate text-[#6F7F90]">{kpi.context}</span>
                </div>
              </div>
            );
          })}
        </section>

        {/* Band 2: Conversations Over Time Chart + Conversations by Tag */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <section
            aria-label="Conversations over time"
            className="flex flex-col rounded-[14px] border border-[#1C2733] bg-[#0D141B] p-5 lg:col-span-8"
          >
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Activity
                    className="size-4 text-[#1FD19A]"
                    aria-hidden="true"
                  />
                  <h2 className="text-base font-semibold text-[#EAF0F6]">
                    Conversations Volume
                  </h2>
                </div>
                <p className="mt-0.5 text-xs text-[#93A1B0]">
                  Inbound threads vs resolved conversations ({activeRangeMeta.label.toLowerCase()}
                  {loading ? " · syncing..." : ""})
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-[#93A1B0]">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="size-2.5 rounded-xs bg-[#38BDF8]"
                  />
                  Inbound
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-0.5 w-3.5 border-t-2 border-dashed border-[#1FD19A]"
                  />
                  Resolved
                </span>
              </div>
            </div>

            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={timeSeries}
                  margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                >
                  <CartesianGrid
                    stroke="#1C2733"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#93A1B0", fontSize: 11 }}
                    axisLine={{ stroke: "#1C2733" }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: "#93A1B0", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0A1016",
                      border: "1px solid #243140",
                      borderRadius: "10px",
                      fontSize: "12px",
                      color: "#EAF0F6",
                    }}
                  />
                  <Bar
                    dataKey="inbound"
                    name="Inbound"
                    fill="#38BDF8"
                    fillOpacity={0.75}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                  />
                  <Area
                    type="monotone"
                    dataKey="resolved"
                    name="Resolved"
                    stroke="#1FD19A"
                    strokeWidth={2}
                    strokeDasharray="4 3"
                    fill="#1FD19A"
                    fillOpacity={0.12}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section
            aria-label="Conversations by tag"
            className="flex flex-col rounded-[14px] border border-[#1C2733] bg-[#0D141B] p-5 lg:col-span-4"
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3
                  className="size-4 text-[#1FD19A]"
                  aria-hidden="true"
                />
                <h2 className="text-base font-semibold text-[#EAF0F6]">
                  Conversations by Tag
                </h2>
              </div>
              <span className="text-[11px] text-[#6F7F90]">Sorted by volume</span>
            </div>

            {sortedTags.length === 0 ? (
              <div className="flex flex-1 items-center justify-center rounded-[10px] border border-dashed border-[#243140] px-4 py-10 text-center text-xs text-[#93A1B0]">
                No tagged conversations in this period.
              </div>
            ) : (
              <div className="space-y-3.5">
                {sortedTags.map((tag, idx) => {
                  const barColor = TAG_COLORS[idx % TAG_COLORS.length]!;
                  return (
                    <div key={tag.label} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex min-w-0 items-center gap-2 font-medium text-[#EAF0F6]">
                          <span
                            aria-hidden="true"
                            className="size-2 shrink-0 rounded-full"
                            style={{ backgroundColor: barColor }}
                          />
                          <span className="truncate">{tag.label}</span>
                        </span>
                        <span className="shrink-0 text-right font-medium text-[#93A1B0] tabular-nums">
                          <span className="text-[#EAF0F6]">
                            {tag.count.toLocaleString()}
                          </span>{" "}
                          · {tag.percent}%
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#0A1016]">
                        <div
                          className="h-full rounded-full transition-[width] duration-300"
                          style={{
                            width: `${Math.min(100, Math.max(2, tag.percent))}%`,
                            backgroundColor: barColor,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Band 3: Agent SLA Performance Table */}
        <section
          aria-label="Agent SLA performance"
          className="overflow-hidden rounded-[14px] border border-[#1C2733] bg-[#0D141B]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1C2733] px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-[#EAF0F6]">
                Agent SLA Performance
              </h2>
              <p className="mt-0.5 text-xs text-[#93A1B0]">
                Resolution volume, first-response speed, and SLA health per
                team member.
              </p>
            </div>
            <span className="rounded-full border border-[#1C2733] bg-[#0A1016] px-2.5 py-1 text-[11px] font-medium text-[#93A1B0] tabular-nums">
              {data.agentPerformance.length}{" "}
              {data.agentPerformance.length === 1 ? "queue" : "queues"}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#1C2733] bg-[#0A1016] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6F7F90]">
                  <th scope="col" className="px-5 py-3">
                    Agent
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Role
                  </th>
                  <th scope="col" className="px-5 py-3 text-right">
                    Resolved
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Avg Response
                  </th>
                  <th scope="col" className="px-5 py-3">
                    SLA Score
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1C2733]">
                {data.agentPerformance.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-10 text-center text-xs text-[#93A1B0]"
                    >
                      No agent activity recorded in this period.
                    </td>
                  </tr>
                ) : (
                  data.agentPerformance.map((agent) => {
                    const isUnassigned =
                      agent.name.trim().toLowerCase() === "unassigned";
                    const slaStatus = getSlaStatus(agent.slaScore);
                    const emptyResp = isMissingMetric(agent.avgResponse);
                    const emptySla = isMissingMetric(agent.slaScore);

                    return (
                      <tr
                        key={agent.name}
                        className={cn(
                          "transition-colors hover:bg-white/[0.02]",
                          isUnassigned && "bg-[#F5A524]/[0.03]",
                        )}
                      >
                        <td className="px-5 py-3.5 font-semibold text-[#EAF0F6]">
                          <div className="flex items-center gap-2.5">
                            {isUnassigned ? (
                              <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-dashed border-[#F5A524]/50 bg-[#F5A524]/10 text-[#F5A524]">
                                <UserX
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                              </span>
                            ) : (
                              <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-[#243140] bg-[#16202A] text-[11px] font-semibold text-[#EAF0F6]">
                                {agent.name
                                  .split(/\s+/)
                                  .filter(Boolean)
                                  .slice(0, 2)
                                  .map((p) => p[0])
                                  .join("")
                                  .toUpperCase()}
                              </span>
                            )}
                            <span>{agent.name}</span>
                            {isUnassigned && (
                              <span className="rounded-full border border-[#F5A524]/35 bg-[#F5A524]/10 px-2 py-0.5 text-[10px] font-medium text-[#F5A524]">
                                Needs owner
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-[#93A1B0]">
                          {agent.role}
                        </td>
                        <td className="px-5 py-3.5 text-right font-medium text-[#EAF0F6] tabular-nums">
                          {agent.resolved}
                        </td>
                        <td className="px-5 py-3.5 tabular-nums">
                          {emptyResp ? (
                            <span className="text-xs italic text-[#6F7F90]">
                              No responses yet
                            </span>
                          ) : (
                            <span className="text-[#EAF0F6]">
                              {agent.avgResponse}
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 font-semibold tabular-nums">
                          {emptySla ? (
                            <span className="text-xs font-normal italic text-[#6F7F90]">
                              No SLA data yet
                            </span>
                          ) : (
                            <span className="text-[#1FD19A]">
                              {agent.slaScore}
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap",
                              slaStatus.badgeClass,
                            )}
                          >
                            <span
                              aria-hidden="true"
                              className={cn(
                                "size-1.5 rounded-full",
                                slaStatus.dotClass,
                              )}
                            />
                            {slaStatus.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
