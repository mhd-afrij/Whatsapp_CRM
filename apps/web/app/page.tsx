"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { OverviewData } from "@whatsapp-crm/shared";
import { Inbox, MessageSquare, TrendingUp } from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { apiRequest } from "@/lib/api";

const FALLBACK_OVERVIEW: OverviewData = {
  storageMode: "memory",
  activeConversations: 128,
  unreadCount: 14,
  pipelineConversion: "64.8%",
  newLeads: 0,
  activeLeads: 0,
  pendingFollowUps: 0,
  unreadConversations: 0,
  webhookLatency: "42ms",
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
      {/* Top Welcome Banner */}
      <div className="mb-6 bg-surface border border-border rounded-xl p-6 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center space-x-2 mb-1">
            <span className="bg-primary-container text-on-primary-container text-[12px] leading-4 px-2.5 py-0.5 rounded-full font-bold">
              WhatsApp Enterprise API Connected
            </span>
            <span className="text-[13px] leading-[18px] text-secondary-text">
              {overview.storageMode === "supabase"
                ? "Supabase DB Sync Active"
                : "API Sync Active"}
            </span>
          </div>
          <h2 className="text-[28px] leading-9 font-bold text-on-surface">
            Welcome back, Alex
          </h2>
          <p className="text-[14px] leading-5 text-secondary-text mt-1">
            You have {overview.unreadCount} unread customer messages awaiting
            response in the Shared Inbox.
          </p>
        </div>
        <div className="flex items-center space-x-3">
          <Link
            href="/analytics"
            className="border border-border text-on-surface px-4 py-2 rounded-lg text-[14px] leading-5 font-medium hover:bg-surface-container transition"
          >
            View Analytics
          </Link>
          <Link
            href="/inbox"
            className="bg-primary text-white px-4 py-2 rounded-lg text-[14px] leading-5 font-medium hover:bg-primary-hover transition"
          >
            Open Shared Inbox
          </Link>
        </div>
      </div>

      {/* Bento Grid Layout for Dashboard Overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-surface border border-border rounded-xl p-6 flex flex-col justify-between shadow-sm">
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="p-2 rounded-lg bg-surface-container text-primary">
                <Inbox className="w-5 h-5" />
              </span>
              <span className="text-success text-[13px] leading-[18px] font-bold flex items-center">
                <TrendingUp className="w-4 h-4 mr-1" /> +12% today
              </span>
            </div>
            <h3 className="text-[16px] leading-6 font-semibold text-on-surface">
              Active Conversations
            </h3>
            <p className="text-[13px] leading-[18px] text-secondary-text mt-1">
              Open chats across all WhatsApp business lines.
            </p>
          </div>
          <div className="mt-6 flex items-baseline justify-between">
            <span className="text-[28px] leading-9 font-bold text-on-surface">
              {overview.activeConversations}
            </span>
            <Link
              href="/inbox"
              className="text-primary text-[13px] leading-[18px] font-bold hover:underline"
            >
              Manage queue →
            </Link>
          </div>
        </div>

        <div className="bg-surface border border-border rounded-xl p-6 flex flex-col justify-between shadow-sm">
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="p-2 rounded-lg bg-surface-container text-info">
                <TrendingUp className="w-5 h-5" />
              </span>
              <span className="text-success text-[13px] leading-[18px] font-bold flex items-center">
                <TrendingUp className="w-4 h-4 mr-1" /> +4.3%
              </span>
            </div>
            <h3 className="text-[16px] leading-6 font-semibold text-on-surface">
              Pipeline Conversion
            </h3>
            <p className="text-[13px] leading-[18px] text-secondary-text mt-1">
              Leads moved to closed-won this week.
            </p>
          </div>
          <div className="mt-6 flex items-baseline justify-between">
            <span className="text-[28px] leading-9 font-bold text-on-surface">
              {overview.pipelineConversion}
            </span>
            <Link
              href="/pipeline"
              className="text-primary text-[13px] leading-[18px] font-bold hover:underline"
            >
              View pipeline →
            </Link>
          </div>
        </div>

        <div className="bg-surface border border-border rounded-xl p-6 flex flex-col justify-between shadow-sm">
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="p-2 rounded-lg bg-surface-container text-warning">
                <MessageSquare className="w-5 h-5" />
              </span>
              <span className="text-success text-[13px] leading-[18px] font-bold bg-success/10 px-2 py-0.5 rounded-full">
                Optimal
              </span>
            </div>
            <h3 className="text-[16px] leading-6 font-semibold text-on-surface">
              Webhook Latency
            </h3>
            <p className="text-[13px] leading-[18px] text-secondary-text mt-1">
              Meta Cloud API response times.
            </p>
          </div>
          <div className="mt-6 flex items-baseline justify-between">
            <span className="text-[28px] leading-9 font-bold text-on-surface">
              {overview.webhookLatency}
            </span>
            <span className="text-secondary-text text-[13px] leading-[18px]">
              99.99% uptime
            </span>
          </div>
        </div>
      </div>

      {/* Recent Activity Section */}
      <div className="mt-6 bg-surface border border-border rounded-xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-[16px] leading-6 font-semibold text-on-surface">
            Recent Team Activity &amp; Audit Trail
          </h3>
          <Link
            href="/audit-logs"
            className="text-primary text-[14px] leading-5 font-medium hover:underline"
          >
            View full logs
          </Link>
        </div>
        <div className="space-y-4">
          {overview.recentActivities.map((activity) => (
            <div
              key={activity.id}
              className="flex items-center justify-between py-3 border-b border-border last:border-0"
            >
              <div className="flex items-center space-x-3">
                <div
                  className={`w-8 h-8 rounded-full bg-surface-container flex items-center justify-center font-bold text-[13px] ${activity.accentClass}`}
                >
                  {activity.initials}
                </div>
                <div>
                  <p className="text-[14px] leading-5 text-on-surface font-medium">
                    {activity.title}
                  </p>
                  <p className="text-[13px] leading-[18px] text-secondary-text">
                    {activity.meta}
                  </p>
                </div>
              </div>
              <span className="text-[12px] leading-4 font-medium bg-surface-container px-2.5 py-1 rounded-md text-on-surface-variant">
                {activity.badge}
              </span>
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
