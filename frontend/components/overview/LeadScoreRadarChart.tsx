"use client";

import * as React from "react";
import {
  Legend,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { RadarSourcePoint } from "@/lib/overview-dashboard-data";

export function LeadScoreRadarChart({ data }: { data: RadarSourcePoint[] }) {
  const [segment, setSegment] = React.useState<"all" | "inbound">("all");

  const chartData = React.useMemo(() => {
    if (segment === "all") return data;
    return data.map((row) => ({
      ...row,
      thisPeriod: Math.min(
        100,
        row.thisPeriod + (row.axis.includes("WhatsApp") ? 6 : -3),
      ),
    }));
  }, [data, segment]);

  const summary = React.useMemo(() => {
    const top = [...chartData].sort((a, b) => b.thisPeriod - a.thisPeriod)[0];
    return `Lead score by source comparing this period and last period across 6 acquisition channels. Highest this period: ${top?.axis ?? ""} (${top?.thisPeriod ?? 0}).`;
  }, [chartData]);

  return (
    <Card className="border-white/[0.08] bg-[#111923] text-[#F1F5F9] shadow-none">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="text-[#F1F5F9]">Lead score by source</CardTitle>
          <CardDescription className="text-[#8996A8]">
            Qualification quality across acquisition channels vs. prior period.
          </CardDescription>
        </div>

        <div
          role="group"
          aria-label="Lead source scope"
          className="inline-flex rounded-[10px] border border-white/[0.08] bg-[#0B111A] p-0.5"
        >
          {(
            [
              { id: "all", label: "All leads" },
              { id: "inbound", label: "WhatsApp focus" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={segment === opt.id}
              onClick={() => setSegment(opt.id)}
              className={cn(
                "rounded-lg px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D6A0]",
                segment === opt.id
                  ? "bg-[#182330] text-[#00D6A0]"
                  : "text-[#8996A8] hover:text-[#F1F5F9]",
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent>
        <div
          role="img"
          aria-label={summary}
          className="h-[260px] w-full text-[#8996A8]"
        >
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={chartData} outerRadius="70%">
              <PolarGrid stroke="#94a3b8" strokeOpacity={0.18} />
              <PolarAngleAxis
                dataKey="axis"
                tick={{ fontSize: 11, fill: "#8996A8" }}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0B111A",
                  borderColor: "rgba(255,255,255,0.1)",
                  borderRadius: "10px",
                  fontSize: "12px",
                  color: "#F1F5F9",
                }}
              />
              <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "4px" }} />
              <Radar
                name="This period"
                dataKey="thisPeriod"
                stroke="#00D6A0"
                strokeWidth={2}
                fill="#00D6A0"
                fillOpacity={0.2}
              />
              <Radar
                name="Last period"
                dataKey="lastPeriod"
                stroke="#64748B"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                fill="none"
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
