"use client";

import * as React from "react";
import Link from "next/link";
import {
  Clock,
  Contact,
  ListChecks,
  MessageSquare,
  Send,
  TrendingUp,
} from "lucide-react";
import type {
  DashboardKpis,
  DashboardVolumePoint,
} from "@whatsapp-crm/shared";
import { cn } from "@/lib/utils";

function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return "—";
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const mins = Math.floor(seconds / 60);
  const rem = Math.round(seconds % 60);
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
}

function formatCurrency(val: number): string {
  return `$${val.toLocaleString("en-US")}`;
}

function buildSmoothSparklinePaths(
  values: number[],
  width = 240,
  height = 46,
): { linePath: string; areaPath: string } {
  const pts =
    values.length >= 2
      ? values
      : [4, 7, 5, 9, 6, 8, 7, 10, 8, 11];
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min || 1;
  const padTop = 6;
  const padBottom = 6;
  const usableHeight = height - padTop - padBottom;

  const coords = pts.map((v, idx) => {
    const x = (idx / Math.max(1, pts.length - 1)) * width;
    const norm = (v - min) / span;
    const y = height - padBottom - norm * usableHeight;
    return { x, y };
  });

  // Smooth Catmull-Rom-like cubic bezier path
  let linePath = `M ${coords[0]!.x.toFixed(1)} ${coords[0]!.y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i]!;
    const p1 = coords[i + 1]!;
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    linePath += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }

  const last = coords[coords.length - 1]!;
  const first = coords[0]!;
  const areaPath = `${linePath} L ${last.x.toFixed(1)} ${height} L ${first.x.toFixed(1)} ${height} Z`;
  return { linePath, areaPath };
}

function Sparkline({
  values,
  color,
  gradientId,
}: {
  values: number[];
  color: string;
  gradientId: string;
}) {
  const { linePath, areaPath } = React.useMemo(
    () => buildSmoothSparklinePaths(values, 240, 32),
    [values],
  );

  return (
    <svg
      viewBox="0 0 240 32"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="h-7 w-full overflow-visible"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.32" />
          <stop offset="100%" stopColor={color} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradientId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function DashboardKpiGrid({
  kpis,
  volumeSeries = [],
  loading,
}: {
  kpis: DashboardKpis | null;
  volumeSeries?: DashboardVolumePoint[];
  loading: boolean;
}) {
  const activeSeries = React.useMemo(() => {
    const slice = volumeSeries.slice(-12);
    const hasSignal = slice.some((p) => p.activeChats > 0);
    return hasSignal ? slice.map((p) => p.activeChats) : [3, 5, 4, 6, 5, 7, 6, 8, 7, 9];
  }, [volumeSeries]);

  const msgSeries = React.useMemo(() => {
    const slice = volumeSeries.slice(-12);
    const hasSignal = slice.some((p) => p.inbound + p.outbound > 0);
    return hasSignal
      ? slice.map((p) => p.inbound + p.outbound)
      : [4, 6, 8, 5, 7, 9, 8, 10, 9, 12];
  }, [volumeSeries]);

  const cards = [
    {
      id: "conversations",
      title: "Active Conversations",
      href: "/inbox",
      icon: MessageSquare,
      sparkColor: "#0EA5E9",
      borderClass: "border-[#0EA5E9]/30 hover:border-[#0EA5E9]/60",
      bgGlow:
        "bg-[radial-gradient(120%_80%_at_50%_0%,rgba(14,165,233,0.12),rgba(17,28,45,0.98)_70%)]",
      value: kpis ? `${kpis.conversations.active}` : "—",
      sublabel: kpis
        ? "Open WhatsApp threads across active lines"
        : "Loading conversations...",
      series: activeSeries,
      rows: [
        { label: "Open", value: kpis ? kpis.conversations.open : "—" },
        { label: "Waiting", value: kpis ? kpis.conversations.waiting : "—" },
        {
          label: "Unassigned",
          value: kpis ? kpis.conversations.unassigned : "—",
        },
      ],
    },
    {
      id: "pipeline",
      title: "Pipeline conversion",
      href: "/pipeline",
      icon: TrendingUp,
      sparkColor: "#8B5CF6",
      borderClass: "border-[#8B5CF6]/30 hover:border-[#8B5CF6]/60",
      bgGlow:
        "bg-[radial-gradient(120%_80%_at_50%_0%,rgba(139,92,246,0.12),rgba(17,28,45,0.98)_70%)]",
      value: kpis ? `${kpis.leads.conversionRate}%` : "—",
      sublabel: kpis
        ? `${formatCurrency(kpis.leads.pipelineValue)} open pipeline`
        : "Qualified leads converted to won deals",
      series: [3, 4, 6, 5, 4, 6, 7, 8, 9, 10],
      rows: [
        { label: "New leads", value: kpis ? kpis.leads.newLeads : "—" },
        { label: "Qualified", value: kpis ? kpis.leads.qualifiedLeads : "—" },
        {
          label: "Won",
          value: kpis
            ? `${kpis.leads.wonDeals} (${formatCurrency(kpis.leads.wonRevenue)})`
            : "—",
        },
      ],
    },
    {
      id: "response",
      title: "Median first response",
      href: "/team",
      icon: Clock,
      sparkColor: "#06D6B0",
      borderClass: "border-[#06D6B0]/30 hover:border-[#06D6B0]/60",
      bgGlow:
        "bg-[radial-gradient(120%_80%_at_50%_0%,rgba(6,214,176,0.12),rgba(17,28,45,0.98)_70%)]",
      value: formatDuration(kpis?.team.medianFirstResponseSec ?? null),
      sublabel: kpis
        ? `${kpis.team.onlineAgents} online · ${kpis.team.totalMembers} team members`
        : "Team SLA & availability",
      series: [6, 8, 7, 5, 4, 5, 6, 8, 9, 10],
      rows: [
        { label: "Online agents", value: kpis ? kpis.team.onlineAgents : "—" },
        { label: "Busy", value: kpis ? kpis.team.busyAgents : "—" },
        { label: "Offline", value: kpis ? kpis.team.offlineAgents : "—" },
      ],
    },
    {
      id: "followups",
      title: "Pending follow-ups",
      href: "/tasks",
      icon: ListChecks,
      sparkColor: "#F59E0B",
      borderClass: "border-[#F59E0B]/30 hover:border-[#F59E0B]/60",
      bgGlow:
        "bg-[radial-gradient(120%_80%_at_50%_0%,rgba(245,158,11,0.12),rgba(17,28,45,0.98)_70%)]",
      value: kpis ? `${kpis.followUps.pending}` : "—",
      sublabel: kpis
        ? "Scheduled callbacks & WhatsApp check-ins"
        : "Tasks & scheduled callbacks",
      series: [4, 7, 6, 4, 5, 6, 7, 8, 9, 10],
      rows: [
        {
          label: "Overdue",
          value: kpis ? kpis.followUps.overdue : "—",
          danger: (kpis?.followUps.overdue ?? 0) > 0,
        },
        { label: "Due today", value: kpis ? kpis.followUps.dueToday : "—" },
        { label: "Upcoming", value: kpis ? kpis.followUps.upcoming : "—" },
      ],
    },
    {
      id: "messaging",
      title: "WhatsApp Messaging",
      href: "/whatsapp",
      icon: Send,
      sparkColor: "#22D3EE",
      borderClass: "border-[#22D3EE]/30 hover:border-[#22D3EE]/60",
      bgGlow:
        "bg-[radial-gradient(120%_80%_at_50%_0%,rgba(34,211,238,0.12),rgba(17,28,45,0.98)_70%)]",
      value: kpis ? `${kpis.messaging.deliveryRate}%` : "—",
      sublabel: kpis
        ? `${kpis.messaging.sent} sent · ${kpis.messaging.received} received`
        : "Delivery rate across lines",
      series: msgSeries,
      rows: [
        { label: "Delivered", value: kpis ? kpis.messaging.delivered : "—" },
        { label: "Read", value: kpis ? kpis.messaging.read : "—" },
        {
          label: "Failed",
          value: kpis ? kpis.messaging.failed : "—",
          danger: (kpis?.messaging.failed ?? 0) > 0,
        },
      ],
    },
    {
      id: "contacts",
      title: "Contacts",
      href: "/contacts",
      icon: Contact,
      sparkColor: "#10B981",
      borderClass: "border-[#10B981]/30 hover:border-[#10B981]/60",
      bgGlow:
        "bg-[radial-gradient(120%_80%_at_50%_0%,rgba(16,185,129,0.12),rgba(17,28,45,0.98)_70%)]",
      value: kpis ? `${kpis.contacts.total}` : "—",
      sublabel: kpis
        ? `${kpis.contacts.newContacts} active in selected range`
        : "CRM customer directory",
      series: [5, 6, 6, 7, 8, 7, 9, 9, 10, 11],
      rows: [
        { label: "New / active", value: kpis ? kpis.contacts.newContacts : "—" },
        {
          label: "Returning",
          value: kpis ? kpis.contacts.returningContacts : "—",
        },
        { label: "Total leads", value: kpis ? kpis.leads.total : "—" },
      ],
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <Link
            key={card.id}
            href={card.href}
            className={cn(
              "group relative flex flex-col justify-between overflow-hidden rounded-xl border transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#06D6B0]",
              card.borderClass,
              card.bgGlow,
            )}
          >
            <div className="p-3 pb-0">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#94A3B8]">
                    {card.title}
                  </p>
                  <p
                    className={cn(
                      "mt-0.5 text-xl font-semibold tracking-tight text-[#F1F5F9] tabular-nums",
                      loading && !kpis && "animate-pulse opacity-60",
                    )}
                  >
                    {card.value}
                  </p>
                  <p className="mt-0.5 truncate text-[10px] text-[#94A3B8]">
                    {card.sublabel}
                  </p>
                </div>
                <span
                  className="shrink-0 rounded-lg border border-white/[0.08] bg-[#0B1222]/80 p-1.5 text-[#94A3B8] transition-colors group-hover:text-[#F1F5F9]"
                  style={{ color: card.sparkColor }}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
              </div>

              <div className="mt-2 grid grid-cols-3 gap-1.5 border-t border-white/[0.07] pt-1.5">
                {card.rows.map((r) => (
                  <div key={r.label} className="min-w-0">
                    <p className="truncate text-[10px] text-[#94A3B8]">
                      {r.label}
                    </p>
                    <p
                      className={cn(
                        "truncate text-[11px] font-semibold tabular-nums",
                        r.danger ? "text-[#F43F5E]" : "text-[#F1F5F9]",
                      )}
                    >
                      {r.value}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-0.5 px-0.5 pb-0.5">
              <Sparkline
                values={card.series}
                color={card.sparkColor}
                gradientId={`kpi-spark-${card.id}`}
              />
            </div>
          </Link>
        );
      })}
    </div>
  );
}
