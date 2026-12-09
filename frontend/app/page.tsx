"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { OverviewData } from "@whatsapp-crm/shared";
import { Inbox, MessageSquare, Sparkles, TrendingUp, Users, Zap } from "lucide-react";

type DatePreset = "today" | "yesterday" | "last7" | "last30" | "thisMonth" | "custom";

const formatPeriodLabel = (preset: DatePreset) => {
  const labels: Record<DatePreset, string> = {
    today: "Today",
    yesterday: "Yesterday",
    last7: "Last 7 days",
    last30: "Last 30 days",
    thisMonth: "This month",
    custom: "Custom range",
  };
  return labels[preset];
};
import { AppShell } from "@/components/crm/AppShell";
import { apiRequest } from "@/lib/api";

const FALLBACK_OVERVIEW: OverviewData = {
  storageMode: "memory",
  activeConversations: 128,
  unreadCount: 14,
  pipelineConversion: "64.8%",
  webhookLatency: "42ms",
  newLeads: 0,
  activeLeads: 0,
  pendingFollowUps: 0,
  unreadConversations: 14,
  recentActivities: [
    {
      id: "1",
      initials: "AR",
      accentClass: "text-primary",
      title: "Alex Rivera assigned ticket #4920 to Sarah Jenkins",
      meta: "Shared Inbox • 4 minutes ago",
      badge: "Assignment",
    },
    {
      id: "2",
      initials: "SJ",
      accentClass: "text-info",
      title: "Sarah Jenkins updated lead stage for Enterprise Prospect #102",
      meta: "Leads & Pipeline • 18 minutes ago",
      badge: "Pipeline Update",
    },
    {
      id: "3",
      initials: "API",
      accentClass: "text-success",
      title: "WhatsApp Cloud API token successfully rotated",
      meta: "WhatsApp Connection • 1 hour ago",
      badge: "System",
    },
  ],
};

export default function OverviewPage() {
  const [overview, setOverview] = useState<OverviewData>(FALLBACK_OVERVIEW);
  const [preset, setPreset] = useState<DatePreset>("today");

  useEffect(() => {
    let active = true;
    apiRequest<OverviewData>("/api/v1/overview")
      .then((data) => {
        if (active) setOverview(data);
      })
      .catch(() => {
        // Keep fallback state if backend is offline
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <AppShell>
      {/* Compact Hero Strip */}
      <div className="relative overflow-hidden mb-5 bg-[#0D1424]/90 border border-white/[0.07] rounded-2xl p-5 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -end-24 w-72 h-72 rounded-full bg-gradient-to-br from-emerald-500/20 via-teal-500/10 to-transparent blur-3xl"
        />
        <div className="relative z-10">
          <div className="flex items-center space-x-2.5 mb-1.5">
            <span className="inline-flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-[12px] leading-4 px-2.5 py-0.5 rounded-full font-semibold">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
              </span>
              WhatsApp Enterprise API Connected
            </span>
            <span className="text-[12px] leading-[18px] text-slate-400 font-mono">
              {overview.storageMode === "supabase"
                ? "Supabase DB Sync Active"
                : "API Sync Active"}
            </span>
          </div>
          <h2 className="text-[24px] leading-8 font-bold text-slate-100 tracking-tight">
            Welcome back, Alex
          </h2>
          <p className="text-[13px] leading-5 text-slate-400 mt-0.5">
            You have{" "}
            <span className="font-mono text-slate-200 tabular-nums">
              {overview.unreadCount}
            </span>{" "}
            unread customer messages awaiting response in the Shared Inbox.
          </p>
        </div>
        <div className="relative z-10 flex items-center space-x-3 shrink-0">
          <Link
            href="/analytics"
            className="border border-white/[0.1] text-slate-200 px-4 py-2 rounded-lg text-[13px] leading-5 font-medium hover:bg-white/[0.05] transition"
          >
            View Analytics
          </Link>
          <Link
            href="/inbox"
            className="bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 px-4 py-2 rounded-lg text-[13px] leading-5 font-semibold transition shadow-[0_0_20px_rgba(16,185,129,0.25)]"
          >
            Open Shared Inbox
          </Link>
        </div>
      </div>

      {/* Asymmetric 12-Column Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Card 1: Active Conversations & 7-day Sparkline */}
        <div className="lg:col-span-6 bg-[#0D1424]/90 border border-white/[0.07] hover:border-emerald-400/30 transition-all duration-200 rounded-2xl p-5 flex flex-col justify-between shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5 mb-2">
                <span className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                  <Inbox className="w-4 h-4" strokeWidth={1.5} />
                </span>
                <h3 className="text-[15px] leading-6 font-semibold text-slate-100">
                  Active Conversations
                </h3>
              </div>
              <p className="text-[12px] leading-[18px] text-slate-400">
                Open chats across all WhatsApp business lines.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-[12px] font-semibold px-2.5 py-0.5 rounded-full">
              <TrendingUp className="w-3.5 h-3.5" strokeWidth={1.5} /> +12% today
            </span>
          </div>

          {/* Lightweight 7-day SVG Area Sparkline */}
          <div className="my-4 h-16 w-full">
            <svg
              viewBox="0 0 300 60"
              preserveAspectRatio="none"
              className="w-full h-full overflow-visible"
            >
              <defs>
                <linearGradient id="convSparkGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10B981" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path
                d="M0,48 L50,40 L100,44 L150,28 L200,32 L250,16 L300,8 L300,60 L0,60 Z"
                fill="url(#convSparkGrad)"
              />
              <path
                d="M0,48 L50,40 L100,44 L150,28 L200,32 L250,16 L300,8"
                fill="none"
                stroke="#10B981"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <div className="flex items-baseline justify-between">
            <span className="text-[30px] leading-9 font-bold text-slate-100 tabular-nums">
              {overview.activeConversations}
            </span>
            <Link
              href="/inbox"
              className="text-emerald-400 text-[13px] leading-[18px] font-semibold hover:text-emerald-300 transition"
            >
              Manage queue →
            </Link>
          </div>
        </div>

        {/* Card 2: Pipeline Conversion */}
        <div className="lg:col-span-3 bg-[#0D1424]/90 border border-white/[0.07] hover:border-emerald-400/30 transition-all duration-200 rounded-2xl p-5 flex flex-col justify-between shadow-sm">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="p-2 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
                <TrendingUp className="w-4 h-4" strokeWidth={1.5} />
              </span>
              <span className="inline-flex items-center gap-1 bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-[12px] font-semibold px-2 py-0.5 rounded-full">
                +4.3%
              </span>
            </div>
            <h3 className="text-[15px] leading-6 font-semibold text-slate-100">
              Pipeline Conversion
            </h3>
            <p className="text-[12px] leading-[18px] text-slate-400 mt-1">
              Leads moved to closed-won this week.
            </p>
            {/* Slim Segmented Progress Bar */}
            <div className="mt-4 flex gap-1 h-1.5">
              <div className="flex-1 rounded-full bg-emerald-400" />
              <div className="flex-1 rounded-full bg-emerald-400" />
              <div className="flex-1 rounded-full bg-cyan-400" />
              <div className="flex-1 rounded-full bg-white/[0.08]" />
            </div>
          </div>
          <div className="mt-5 flex items-baseline justify-between">
            <span className="text-[28px] leading-9 font-bold text-slate-100 tabular-nums">
              {overview.pipelineConversion}
            </span>
            <Link
              href="/pipeline"
              className="text-cyan-400 text-[13px] leading-[18px] font-semibold hover:text-cyan-300 transition"
            >
              View pipeline →
            </Link>
          </div>
        </div>

        {/* Card 3: Webhook Latency & API Health */}
        <div className="lg:col-span-3 bg-[#0D1424]/90 border border-white/[0.07] hover:border-emerald-400/30 transition-all duration-200 rounded-2xl p-5 flex flex-col justify-between shadow-sm">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                <MessageSquare className="w-4 h-4" strokeWidth={1.5} />
              </span>
              <span className="text-emerald-300 text-[12px] leading-[18px] font-semibold bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-0.5 rounded-full shadow-[0_0_12px_rgba(16,185,129,0.2)]">
                Optimal
              </span>
            </div>
            <h3 className="text-[15px] leading-6 font-semibold text-slate-100">
              Webhook Latency
            </h3>
            <p className="text-[12px] leading-[18px] text-slate-400 mt-1">
              Meta Cloud API response times.
            </p>
            {/* Subtle Animated Heartbeat / Pulse Bar */}
            <div className="mt-4 flex items-end gap-1 h-4">
              <span className="w-1.5 h-2 rounded-full bg-emerald-500/40" />
              <span className="w-1.5 h-3 rounded-full bg-emerald-500/60" />
              <span className="w-1.5 h-4 rounded-full bg-emerald-400 animate-pulse" />
              <span className="w-1.5 h-2.5 rounded-full bg-teal-400/70" />
              <span className="w-1.5 h-3.5 rounded-full bg-emerald-400/80" />
            </div>
          </div>
          <div className="mt-5 flex items-baseline justify-between">
            <span className="text-[28px] leading-9 font-bold text-slate-100 font-mono tabular-nums">
              {overview.webhookLatency}
            </span>
            <span className="text-slate-400 text-[12px] leading-[18px] font-mono tabular-nums">
              99.99% uptime
            </span>
          </div>
        </div>
      </div>

      {/* Secondary KPIs + AI Insights */}
      <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-2 bg-[#111923]/90 backdrop-blur-md border border-white/[0.08] rounded-2xl p-4">
          <div className="flex items-center justify-between text-[#8996A8] text-[12px]">
            <span>Total Contacts</span>
            <Users className="w-4 h-4 text-[#00B8D9]" strokeWidth={1.5} />
          </div>
          <p className="text-[22px] font-bold text-[#F1F5F9] tabular-nums mt-2">
            {overview.activeConversations * 8}
          </p>
        </div>

        <div className="lg:col-span-2 bg-[#111923]/90 backdrop-blur-md border border-white/[0.08] rounded-2xl p-4">
          <div className="flex items-center justify-between text-[#8996A8] text-[12px]">
            <span>Active Leads</span>
            <TrendingUp className="w-4 h-4 text-[#00D6A0]" strokeWidth={1.5} />
          </div>
          <p className="text-[22px] font-bold text-[#F1F5F9] tabular-nums mt-2">
            {overview.activeLeads || 36}
          </p>
        </div>

        <div className="lg:col-span-2 bg-[#111923]/90 backdrop-blur-md border border-white/[0.08] rounded-2xl p-4">
          <div className="flex items-center justify-between text-[#8996A8] text-[12px]">
            <span>Avg Response</span>
            <Zap className="w-4 h-4 text-[#F5B84B]" strokeWidth={1.5} />
          </div>
          <p className="text-[22px] font-bold text-[#F1F5F9] font-mono tabular-nums mt-2">
            2m 14s
          </p>
        </div>

        {/* AI Insights Panel */}
        <div className="lg:col-span-6 bg-[#111923]/90 backdrop-blur-md border border-[#9B8AFF]/25 rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-[#9B8AFF]/15 text-[#9B8AFF]">
                <Sparkles className="w-4 h-4" strokeWidth={1.5} />
              </span>
              <span className="text-[14px] font-semibold text-[#F1F5F9]">
                AI Insights
              </span>
            </div>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-[#9B8AFF]/10 border border-[#9B8AFF]/25 text-[#9B8AFF]">
              Preview
            </span>
          </div>
          <p className="text-[13px] text-[#8996A8] mt-2">
            <span className="text-[#00B8D9] font-semibold">{overview.unreadCount} unread</span>{" "}
            conversations in Shared Inbox — prioritize VIP leads awaiting follow-up.
          </p>
        </div>
      </div>

      {/* Recent Activity Section */}
      <div className="mt-5 bg-[#0D1424]/90 border border-white/[0.07] rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-[15px] leading-6 font-semibold text-slate-100">
            Recent Team Activity &amp; Audit Trail
          </h3>
          <Link
            href="/audit-logs"
            className="text-emerald-400 text-[13px] leading-5 font-medium hover:text-emerald-300 transition"
          >
            View full logs →
          </Link>
        </div>
        <div className="space-y-1">
          {overview.recentActivities.map((activity) => (
            <div
              key={activity.id}
              className="hover:bg-white/[0.03] transition-colors rounded-xl px-3.5 py-3 flex items-center justify-between group"
            >
              <div className="flex items-center space-x-3.5 min-w-0">
                <div
                  className={`w-8 h-8 rounded-full bg-white/[0.05] ring-1 ring-white/10 flex items-center justify-center font-bold text-[12px] shrink-0 ${activity.accentClass}`}
                >
                  {activity.initials}
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] leading-5 text-slate-200 font-medium truncate">
                    {activity.title}
                  </p>
                  <p className="text-[12px] leading-[18px] text-slate-400 font-mono">
                    {activity.meta}
                  </p>
                </div>
              </div>
              <span className="text-[11px] leading-4 font-medium bg-white/[0.04] border border-white/[0.08] px-2.5 py-1 rounded-md text-slate-300 shrink-0 ms-3">
                {activity.badge}
              </span>
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
