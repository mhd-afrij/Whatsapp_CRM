"use client";

import * as React from "react";
import { Calendar, Download } from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { StatCards } from "@/components/overview/StatCards";
import { ConversationsOverTimeChart } from "@/components/overview/ConversationsOverTimeChart";
import { PipelineByQuarterChart } from "@/components/overview/PipelineByQuarterChart";
import { LeadScoreRadarChart } from "@/components/overview/LeadScoreRadarChart";
import { InboundVolumeHeatmap } from "@/components/overview/InboundVolumeHeatmap";
import { RecentConversationsTable } from "@/components/overview/RecentConversationsTable";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  conversations,
  heatmap,
  kpis,
  quarterly,
  radar,
  volume,
  type DateRangePreset,
} from "@/lib/overview-dashboard-data";

const DATE_RANGE_LABELS: Record<DateRangePreset, string> = {
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "90d": "Last 90 days",
  custom: "Custom range",
};

export function OverviewDashboard() {
  const [dateRange, setDateRange] = React.useState<DateRangePreset>("30d");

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
      "Last message",
      "Response time (s)",
      "Status",
    ].join(",");
    const lines = conversations.map((c) =>
      [
        `"${c.contact.replace(/"/g, '""')}"`,
        `"${c.phone}"`,
        `"${c.stage}"`,
        `"${c.assignee}"`,
        `"${c.lastMessageAt}"`,
        c.responseTimeSec,
        `"${c.status}"`,
      ].join(","),
    );
    const blob = new Blob([[header, ...lines].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "crm-workspace-conversations.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const chartRange: "7d" | "30d" | "90d" =
    dateRange === "7d" ? "7d" : dateRange === "90d" ? "90d" : "30d";

  return (
    <AppShell searchPlaceholder="Search conversations, contacts, or tickets...">
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1">
            <h1 className="text-xl font-semibold tracking-tight text-[#F1F5F9]">
              Welcome back
            </h1>
            <p className="text-xs text-[#8996A8]">
              WhatsApp sales and support activity across your connected
              workspace lines.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Select date range"
                className="inline-flex h-8 items-center gap-1.5 rounded-[12px] border border-white/[0.08] bg-[#111923] px-3 text-xs font-medium text-[#F1F5F9] hover:bg-[#182330] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D6A0]"
              >
                <Calendar className="size-3.5 text-[#8996A8]" />
                <span>{DATE_RANGE_LABELS[dateRange]}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="border-white/[0.08] bg-[#111923] text-[#F1F5F9]"
              >
                <DropdownMenuItem
                  onClick={() => setDateRange("7d")}
                  className="data-[highlighted]:bg-[#182330] data-[highlighted]:text-[#F1F5F9]"
                >
                  7d — Last 7 days
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setDateRange("30d")}
                  className="data-[highlighted]:bg-[#182330] data-[highlighted]:text-[#F1F5F9]"
                >
                  30d — Last 30 days
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setDateRange("90d")}
                  className="data-[highlighted]:bg-[#182330] data-[highlighted]:text-[#F1F5F9]"
                >
                  90d — Last 90 days
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setDateRange("custom")}
                  className="data-[highlighted]:bg-[#182330] data-[highlighted]:text-[#F1F5F9]"
                >
                  Custom range
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Export report"
                className="inline-flex h-8 items-center gap-1.5 rounded-[12px] border border-white/[0.08] bg-[#111923] px-3 text-xs font-medium text-[#F1F5F9] hover:bg-[#182330] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D6A0]"
              >
                <Download className="size-3.5 text-[#8996A8]" />
                <span>Export</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="border-white/[0.08] bg-[#111923] text-[#F1F5F9]"
              >
                <DropdownMenuItem
                  onClick={() => handleExport("csv")}
                  className="data-[highlighted]:bg-[#182330] data-[highlighted]:text-[#F1F5F9]"
                >
                  Export as CSV
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => handleExport("pdf")}
                  className="data-[highlighted]:bg-[#182330] data-[highlighted]:text-[#F1F5F9]"
                >
                  Export as PDF
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <StatCards kpis={kpis} />

        <section
          aria-label="Conversation and pipeline analytics"
          className="grid grid-cols-1 gap-4 xl:grid-cols-2"
        >
          <ConversationsOverTimeChart
            key={chartRange}
            data={volume}
            defaultRange={chartRange}
          />
          <PipelineByQuarterChart data={quarterly} />
          <LeadScoreRadarChart data={radar} />
          <InboundVolumeHeatmap data={heatmap} />
        </section>

        <RecentConversationsTable initialRows={conversations} />
      </div>
    </AppShell>
  );
}
