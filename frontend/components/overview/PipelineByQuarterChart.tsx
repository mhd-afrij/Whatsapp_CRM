"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { QuarterlyPipelinePoint } from "@/lib/overview-dashboard-data";

export function PipelineByQuarterChart({
  data,
}: {
  data: QuarterlyPipelinePoint[];
}) {
  const [metric, setMetric] = React.useState<"both" | "leads" | "won">("both");

  const summary = React.useMemo(() => {
    const latest = data[data.length - 1];
    return `Pipeline by quarter across last 4 quarters. Latest quarter ${latest?.quarter ?? ""}: ${latest?.leadsCreated ?? 0} leads created and ${latest?.dealsWon ?? 0} deals won.`;
  }, [data]);

  return (
    <Card className="border-white/[0.08] bg-[#111923] text-[#F1F5F9] shadow-none">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="text-[#F1F5F9]">Pipeline by quarter</CardTitle>
          <CardDescription className="text-[#8996A8]">
            Leads created and deals won across the last 4 quarters.
          </CardDescription>
        </div>

        <div
          role="group"
          aria-label="Pipeline series filter"
          className="inline-flex rounded-[10px] border border-white/[0.08] bg-[#0B111A] p-0.5"
        >
          {(
            [
              { id: "both", label: "Both" },
              { id: "leads", label: "Leads" },
              { id: "won", label: "Won" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={metric === opt.id}
              onClick={() => setMetric(opt.id)}
              className={cn(
                "rounded-lg px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D6A0]",
                metric === opt.id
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
            <AreaChart
              data={data}
              margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
            >
              <CartesianGrid
                vertical={false}
                stroke="#94a3b8"
                strokeOpacity={0.12}
              />
              <XAxis
                dataKey="quarter"
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: "#8996A8" }}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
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
              <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
              {metric !== "won" && (
                <Area
                  type="monotone"
                  dataKey="leadsCreated"
                  name="Leads created"
                  stroke="#5EEAD4"
                  strokeWidth={2}
                  fill="#5EEAD4"
                  fillOpacity={0.2}
                />
              )}
              {metric !== "leads" && (
                <Area
                  type="monotone"
                  dataKey="dealsWon"
                  name="Deals won"
                  stroke="#00D6A0"
                  strokeWidth={2}
                  fill="#00D6A0"
                  fillOpacity={0.2}
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
