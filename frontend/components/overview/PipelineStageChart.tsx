"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  DashboardLeadSourceMetric,
  DashboardPipelineStageMetric,
} from "@whatsapp-crm/shared";

export function PipelineStageChart({
  stages,
  sources,
}: {
  stages: DashboardPipelineStageMetric[];
  sources: DashboardLeadSourceMetric[];
}) {
  const [tab, setTab] = React.useState<"stages" | "sources">("stages");

  const chartData =
    tab === "stages"
      ? stages.map((s) => ({
          name: s.stage,
          count: s.count,
          value: s.value,
        }))
      : sources.map((s) => ({
          name: s.source,
          count: s.count,
          value: s.value,
        }));

  return (
    <section className="rounded-2xl border border-[#26364B] bg-[#111C2D] p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-[#F1F5F9]">
            Pipeline & Lead Sources
          </h2>
          <p className="text-xs text-[#94A3B8]">
            {tab === "stages"
              ? "Active leads and pipeline value across stages"
              : "Lead acquisition breakdown by source or tag"}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Pipeline chart view"
          className="inline-flex rounded-xl border border-[#26364B] bg-[#0B1222] p-0.5 text-xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "stages"}
            onClick={() => setTab("stages")}
            className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
              tab === "stages"
                ? "bg-[#16243A] text-[#06D6B0]"
                : "text-[#94A3B8] hover:text-[#F1F5F9]"
            }`}
          >
            By Stage
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "sources"}
            onClick={() => setTab("sources")}
            className={`rounded-lg px-2.5 py-1 font-medium transition-colors ${
              tab === "sources"
                ? "bg-[#16243A] text-[#06D6B0]"
                : "text-[#94A3B8] hover:text-[#F1F5F9]"
            }`}
          >
            By Source
          </button>
        </div>
      </div>

      {chartData.length === 0 ? (
        <div className="mt-4 flex h-[220px] items-center justify-center rounded-xl border border-dashed border-[#26364B] bg-[#0B1222] text-xs text-[#94A3B8]">
          No pipeline or lead data in this view.
        </div>
      ) : (
        <div className="mt-4 h-[220px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
            >
              <CartesianGrid stroke="#26364B" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fill: "#94A3B8", fontSize: 11 }}
                axisLine={{ stroke: "#26364B" }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: "#94A3B8", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: "rgba(34, 211, 238, 0.06)" }}
                contentStyle={{
                  backgroundColor: "#0B1222",
                  borderColor: "#26364B",
                  borderRadius: "12px",
                  color: "#F1F5F9",
                  fontSize: "12px",
                }}
              />
              <Bar
                dataKey="count"
                name="Leads"
                fill="#06D6B0"
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
