"use client";

import { useEffect, useState } from "react";
import {
  BarChart3,
  Clock,
  CheckCircle2,
  MessageSquare,
  TrendingUp,
} from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { apiRequest } from "@/lib/api";

type RangePreset = "today" | "7d" | "30d";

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
}

const FALLBACK_ANALYTICS: Record<RangePreset, AnalyticsData> = {
  today: {
    totalConversations: 142,
    avgResponseTime: "2m 14s",
    resolutionRate: "91.5%",
    pipelineValue: "$18,400",
    agentPerformance: [
      { name: "Alex Rivera", role: "Senior Agent", resolved: 48, avgResponse: "1m 45s", slaScore: "98%" },
      { name: "Sarah Jenkins", role: "Sales Lead", resolved: 39, avgResponse: "2m 10s", slaScore: "95%" },
      { name: "Marcus Chen", role: "Support", resolved: 34, avgResponse: "2m 50s", slaScore: "92%" },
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
      { name: "Alex Rivera", role: "Senior Agent", resolved: 312, avgResponse: "1m 52s", slaScore: "97%" },
      { name: "Sarah Jenkins", role: "Sales Lead", resolved: 284, avgResponse: "2m 20s", slaScore: "94%" },
      { name: "Marcus Chen", role: "Support", resolved: 241, avgResponse: "3m 05s", slaScore: "91%" },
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
      { name: "Alex Rivera", role: "Senior Agent", resolved: 1340, avgResponse: "1m 58s", slaScore: "97%" },
      { name: "Sarah Jenkins", role: "Sales Lead", resolved: 1180, avgResponse: "2m 25s", slaScore: "95%" },
      { name: "Marcus Chen", role: "Support", resolved: 1020, avgResponse: "3m 12s", slaScore: "92%" },
    ],
    tagBreakdown: [
      { label: "Sales Inquiry", count: 1690, percent: 41 },
      { label: "Support Ticket", count: 1280, percent: 31 },
      { label: "Order Status", count: 740, percent: 18 },
      { label: "VIP", count: 410, percent: 10 },
    ],
  },
};

export default function AnalyticsPage() {
  const [range, setRange] = useState<RangePreset>("7d");
  const [data, setData] = useState<AnalyticsData>(FALLBACK_ANALYTICS["7d"]);

  useEffect(() => {
    let active = true;
    apiRequest<AnalyticsData>(`/api/v1/analytics?range=${range}`)
      .then((res) => {
        if (active && res) setData(res);
      })
      .catch(() => {
        // Keep fallback data if backend endpoint is unavailable
      });
    return () => {
      active = false;
    };
  }, [range]);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-[28px] leading-9 font-bold text-on-surface">
              Analytics & Reports
            </h1>
            <p className="text-[14px] text-secondary-text mt-1">
              Track conversation response times, pipeline conversion rates, and team SLA performance
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-border bg-surface p-1">
            {(
              [
                { id: "today", label: "Today" },
                { id: "7d", label: "Last 7 Days" },
                { id: "30d", label: "Last 30 Days" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setRange(item.id);
                  setData(FALLBACK_ANALYTICS[item.id]);
                }}
                className={`px-3 py-1.5 rounded-md text-[13px] font-medium transition cursor-pointer ${
                  range === item.id
                    ? "bg-primary text-white"
                    : "text-secondary-text hover:text-on-surface"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-surface border border-border rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-secondary-text text-[13px]">
              <span>Total Conversations</span>
              <MessageSquare className="w-4 h-4 text-primary" />
            </div>
            <p className="text-[28px] font-bold text-on-surface mt-2">
              {data.totalConversations.toLocaleString()}
            </p>
          </div>

          <div className="bg-surface border border-border rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-secondary-text text-[13px]">
              <span>Avg First Response</span>
              <Clock className="w-4 h-4 text-info" />
            </div>
            <p className="text-[28px] font-bold text-on-surface mt-2">
              {data.avgResponseTime}
            </p>
          </div>

          <div className="bg-surface border border-border rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-secondary-text text-[13px]">
              <span>Resolution Rate</span>
              <CheckCircle2 className="w-4 h-4 text-success" />
            </div>
            <p className="text-[28px] font-bold text-on-surface mt-2">
              {data.resolutionRate}
            </p>
          </div>

          <div className="bg-surface border border-border rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-secondary-text text-[13px]">
              <span>Pipeline Value</span>
              <TrendingUp className="w-4 h-4 text-primary" />
            </div>
            <p className="text-[28px] font-bold text-on-surface mt-2">
              {data.pipelineValue}
            </p>
          </div>
        </div>

        {/* Agent Performance & Tag Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-surface border border-border rounded-xl p-6 shadow-sm">
            <h2 className="text-[18px] font-bold text-on-surface mb-4">
              Agent SLA Performance
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[14px]">
                <thead>
                  <tr className="border-b border-border text-secondary-text text-[12px] uppercase">
                    <th className="py-2.5 pr-4">Agent</th>
                    <th className="py-2.5 pr-4">Role</th>
                    <th className="py-2.5 pr-4">Resolved</th>
                    <th className="py-2.5 pr-4">Avg Response</th>
                    <th className="py-2.5">SLA Score</th>
                  </tr>
                </thead>
                <tbody>
                  {data.agentPerformance.map((agent) => (
                    <tr
                      key={agent.name}
                      className="border-b border-border last:border-b-0"
                    >
                      <td className="py-3 pr-4 font-semibold text-on-surface">
                        {agent.name}
                      </td>
                      <td className="py-3 pr-4 text-secondary-text">
                        {agent.role}
                      </td>
                      <td className="py-3 pr-4">{agent.resolved}</td>
                      <td className="py-3 pr-4">{agent.avgResponse}</td>
                      <td className="py-3 font-semibold text-success">
                        {agent.slaScore}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-surface border border-border rounded-xl p-6 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <BarChart3 className="w-4 h-4 text-primary" />
              <h2 className="text-[18px] font-bold text-on-surface">
                Conversations by Tag
              </h2>
            </div>
            <div className="space-y-4">
              {data.tagBreakdown.map((tag) => (
                <div key={tag.label}>
                  <div className="flex justify-between text-[13px] mb-1">
                    <span className="font-medium text-on-surface">
                      {tag.label}
                    </span>
                    <span className="text-secondary-text">
                      {tag.count} ({tag.percent}%)
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-background overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full"
                      style={{ width: `${tag.percent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
