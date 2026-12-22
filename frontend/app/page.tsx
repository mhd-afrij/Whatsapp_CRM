"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { OverviewData } from "@whatsapp-crm/shared";
import { Inbox, MessageSquare, TrendingUp, Users, Zap } from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { apiRequest } from "@/lib/api";

const EMPTY_OVERVIEW: OverviewData = {
  storageMode: "memory",
  activeConversations: 0,
  unreadCount: 0,
  pipelineConversion: "0%",
  webhookLatency: "—",
  newLeads: 0,
  activeLeads: 0,
  pendingFollowUps: 0,
  unreadConversations: 0,
  recentActivities: [],
};

export default function OverviewPage() {
  const [overview, setOverview] = useState<OverviewData>(EMPTY_OVERVIEW);
  const [contactCount, setContactCount] = useState(0);
  const [connectedAccounts, setConnectedAccounts] = useState(0);
  const [firstName, setFirstName] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<OverviewData>("/api/v1/overview").catch(() => null),
      apiRequest<{ data: unknown[] }>("/api/v1/contacts").catch(() => null),
      apiRequest<{ data: Array<{ status: string }> }>("/api/whatsapp/accounts").catch(
        () => null,
      ),
      apiRequest<{ user?: { name?: string } }>("/api/v1/auth/me").catch(() => null),
    ]).then(([ov, contactsRes, accountsRes, meRes]) => {
      if (!active) return;
      if (ov) setOverview(ov);
      if (contactsRes?.data) setContactCount(contactsRes.data.length);
      if (accountsRes?.data) {
        setConnectedAccounts(
          accountsRes.data.filter((a) => a.status === "CONNECTED").length,
        );
      }
      if (meRes?.user?.name) {
        setFirstName(meRes.user.name.trim().split(/\s+/)[0] || null);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <AppShell>
      {/* Compact Hero Strip */}
      <div className="relative overflow-hidden mb-5 bg-[#111820] border border-[#222D38] rounded-2xl p-5 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="relative z-10">
          <div className="flex items-center space-x-2.5 mb-1.5">
            <span className="inline-flex items-center gap-1.5 bg-[#16202A] border border-[#253240] text-[#EAF0F6] text-[12px] leading-4 px-2.5 py-0.5 rounded-full font-semibold">
              <span
                className={`inline-flex rounded-full h-2 w-2 ${
                  connectedAccounts > 0 ? "bg-[#1FD19A]" : "bg-[#F5A524]"
                }`}
              />
              {connectedAccounts > 0
                ? `${connectedAccounts} WhatsApp ${
                    connectedAccounts === 1 ? "account" : "accounts"
                  } connected`
                : "No WhatsApp accounts connected"}
            </span>
            <span className="text-[12px] leading-[18px] text-[#93A1B0] font-mono">
              {overview.storageMode === "supabase"
                ? "Supabase DB Sync Active"
                : "Local Store Active"}
            </span>
          </div>
          <h2 className="text-[24px] leading-8 font-bold text-[#EAF0F6] tracking-tight">
            {firstName ? `Welcome back, ${firstName}` : "Welcome back"}
          </h2>
          <p className="text-[13px] leading-5 text-[#93A1B0] mt-0.5">
            You have{" "}
            <span className="font-mono text-[#EAF0F6] tabular-nums">
              {overview.unreadCount}
            </span>{" "}
            unread customer messages awaiting response in the Shared Inbox.
          </p>
        </div>
        <div className="relative z-10 flex items-center space-x-3 shrink-0">
          <Link
            href="/analytics"
            className="border border-[#344453] text-[#EAF0F6] px-4 py-2 rounded-lg text-[13px] leading-5 font-medium hover:bg-[#16202A] transition"
          >
            View Analytics
          </Link>
          <Link
            href="/inbox"
            className="bg-[#1FD19A] hover:bg-[#19b887] text-[#04241A] px-4 py-2 rounded-lg text-[13px] leading-5 font-semibold transition"
          >
            Open Shared Inbox
          </Link>
        </div>
      </div>

      {/* Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 bg-[#111820] border border-[#222D38] rounded-2xl p-5 flex flex-col justify-between shadow-sm">
          <div>
            <div className="flex items-center gap-2.5 mb-2">
              <span className="p-2 rounded-lg bg-[#16202A] border border-[#253240] text-[#1FD19A]">
                <Inbox className="w-4 h-4" strokeWidth={1.5} />
              </span>
              <h3 className="text-[15px] leading-6 font-semibold text-[#EAF0F6]">
                Active Conversations
              </h3>
            </div>
            <p className="text-[12px] leading-[18px] text-[#93A1B0]">
              Open chats across all WhatsApp business lines.
            </p>
          </div>

          <div className="mt-6 flex items-baseline justify-between">
            <span className="text-[30px] leading-9 font-bold text-[#EAF0F6] tabular-nums">
              {overview.activeConversations}
            </span>
            <Link
              href="/inbox"
              className="text-[#1FD19A] text-[13px] leading-[18px] font-semibold hover:underline transition"
            >
              Manage queue →
            </Link>
          </div>
        </div>

        <div className="lg:col-span-3 bg-[#111820] border border-[#222D38] rounded-2xl p-5 flex flex-col justify-between shadow-sm">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="p-2 rounded-lg bg-[#16202A] border border-[#253240] text-[#1FD19A]">
                <TrendingUp className="w-4 h-4" strokeWidth={1.5} />
              </span>
            </div>
            <h3 className="text-[15px] leading-6 font-semibold text-[#EAF0F6]">
              Pipeline Conversion
            </h3>
            <p className="text-[12px] leading-[18px] text-[#93A1B0] mt-1">
              Closed-won leads ratio.
            </p>
          </div>
          <div className="mt-5 flex items-baseline justify-between">
            <span className="text-[28px] leading-9 font-bold text-[#EAF0F6] tabular-nums">
              {overview.pipelineConversion}
            </span>
            <Link
              href="/pipeline"
              className="text-[#1FD19A] text-[13px] leading-[18px] font-semibold hover:underline transition"
            >
              View pipeline →
            </Link>
          </div>
        </div>

        <div className="lg:col-span-3 bg-[#111820] border border-[#222D38] rounded-2xl p-5 flex flex-col justify-between shadow-sm">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="p-2 rounded-lg bg-[#16202A] border border-[#253240] text-[#1FD19A]">
                <MessageSquare className="w-4 h-4" strokeWidth={1.5} />
              </span>
            </div>
            <h3 className="text-[15px] leading-6 font-semibold text-[#EAF0F6]">
              WhatsApp Accounts
            </h3>
            <p className="text-[12px] leading-[18px] text-[#93A1B0] mt-1">
              Connected Baileys sessions.
            </p>
          </div>
          <div className="mt-5 flex items-baseline justify-between">
            <span className="text-[28px] leading-9 font-bold text-[#EAF0F6] font-mono tabular-nums">
              {connectedAccounts}
            </span>
            <Link
              href="/whatsapp"
              className="text-[#1FD19A] text-[13px] leading-[18px] font-semibold hover:underline transition"
            >
              Manage →
            </Link>
          </div>
        </div>
      </div>

      {/* Secondary KPIs */}
      <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#111820] border border-[#222D38] rounded-2xl p-4">
          <div className="flex items-center justify-between text-[#93A1B0] text-[12px]">
            <span>Total Contacts</span>
            <Users className="w-4 h-4 text-[#1FD19A]" strokeWidth={1.5} />
          </div>
          <p className="text-[22px] font-bold text-[#EAF0F6] tabular-nums mt-2">
            {contactCount}
          </p>
        </div>

        <div className="bg-[#111820] border border-[#222D38] rounded-2xl p-4">
          <div className="flex items-center justify-between text-[#93A1B0] text-[12px]">
            <span>Active Leads</span>
            <TrendingUp className="w-4 h-4 text-[#1FD19A]" strokeWidth={1.5} />
          </div>
          <p className="text-[22px] font-bold text-[#EAF0F6] tabular-nums mt-2">
            {overview.activeLeads}
          </p>
        </div>

        <div className="bg-[#111820] border border-[#222D38] rounded-2xl p-4">
          <div className="flex items-center justify-between text-[#93A1B0] text-[12px]">
            <span>Pending Follow-ups</span>
            <Zap className="w-4 h-4 text-[#F5A524]" strokeWidth={1.5} />
          </div>
          <p className="text-[22px] font-bold text-[#EAF0F6] font-mono tabular-nums mt-2">
            {overview.pendingFollowUps}
          </p>
        </div>
      </div>

      {/* Recent Activity Section */}
      <div className="mt-5 bg-[#111820] border border-[#222D38] rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-[15px] leading-6 font-semibold text-[#EAF0F6]">
            Recent Team Activity &amp; Audit Trail
          </h3>
          <Link
            href="/audit-logs"
            className="text-[#1FD19A] text-[13px] leading-5 font-medium hover:underline transition"
          >
            View full logs →
          </Link>
        </div>
        {overview.recentActivities.length === 0 ? (
          <p className="text-[13px] text-[#93A1B0] py-4">
            No recent activity yet.
          </p>
        ) : (
          <div className="space-y-1">
            {overview.recentActivities.map((activity) => (
              <div
                key={activity.id}
                className="hover:bg-[#16202A] transition-colors rounded-xl px-3.5 py-3 flex items-center justify-between"
              >
                <div className="flex items-center space-x-3.5 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-full bg-[#16202A] border border-[#253240] flex items-center justify-center font-bold text-[12px] shrink-0 ${activity.accentClass}`}
                  >
                    {activity.initials}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13px] leading-5 text-[#EAF0F6] font-medium truncate">
                      {activity.title}
                    </p>
                    <p className="text-[12px] leading-[18px] text-[#93A1B0] font-mono">
                      {activity.meta}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] leading-4 font-medium bg-[#16202A] border border-[#253240] px-2.5 py-1 rounded-md text-[#EAF0F6] shrink-0 ms-3">
                  {activity.badge}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
