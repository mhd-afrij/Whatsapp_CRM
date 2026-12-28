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
      value: kpis ? `${kpis.conversations.active}` : "—",
      sublabel: kpis
        ? `${kpis.conversations.total} total · ${kpis.conversations.resolved} resolved`
        : "Open WhatsApp threads",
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
      value: kpis ? `${kpis.leads.conversionRate}%` : "—",
      sublabel: kpis
        ? `${formatCurrency(kpis.leads.pipelineValue)} open pipeline`
        : "Won deals vs total leads",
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
      value: formatDuration(kpis?.team.medianFirstResponseSec ?? null),
      sublabel: kpis
        ? `${kpis.team.onlineAgents} online · ${kpis.team.totalMembers} team members`
        : "Team availability",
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
      value: kpis ? `${kpis.followUps.pending}` : "—",
      sublabel: kpis
        ? `${kpis.followUps.completed} completed`
        : "Callbacks & tasks",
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
      value: kpis ? `${kpis.messaging.deliveryRate}%` : "—",
      sublabel: kpis
        ? `${kpis.messaging.sent} sent · ${kpis.messaging.received} received`
        : "Delivery rate",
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
      value: kpis ? `${kpis.contacts.total}` : "—",
      sublabel: kpis
        ? `${kpis.contacts.newContacts} active in range`
        : "Customer directory",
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
            className="group relative flex flex-col justify-between overflow-hidden rounded-xl border border-[#1C2733] bg-[#111820] transition-colors duration-150 hover:border-[#2A3A4B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
          >
            <div className="p-3 pb-0">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#93A1B0]">
                    {card.title}
                  </p>
                  <p
                    className={cn(
                      "mt-0.5 text-xl font-semibold tracking-tight text-[#EAF0F6] tabular-nums",
                      loading && !kpis && "animate-pulse opacity-60",
                    )}
                  >
                    {card.value}
                  </p>
                  <p className="mt-0.5 truncate text-[10px] text-[#93A1B0]">
                    {card.sublabel}
                  </p>
                </div>
                <span className="shrink-0 rounded-lg border border-[#1C2733] bg-[#0A0F14] p-1.5 text-[#93A1B0] transition-colors group-hover:text-[#1FD19A]">
                  <Icon className="h-3.5 w-3.5" />
                </span>
              </div>

              <div className="mt-2 grid grid-cols-3 gap-1.5 border-t border-[#1C2733] pt-1.5">
                {card.rows.map((r) => (
                  <div key={r.label} className="min-w-0">
                    <p className="truncate text-[10px] text-[#93A1B0]">
                      {r.label}
                    </p>
                    <p
                      className={cn(
                        "truncate text-[11px] font-semibold tabular-nums",
                        r.danger ? "text-[#F43F5E]" : "text-[#EAF0F6]",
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
                color="#1FD19A"
                gradientId={`kpi-spark-${card.id}`}
              />
            </div>
          </Link>
        );
      })}
    </div>
  );
}
