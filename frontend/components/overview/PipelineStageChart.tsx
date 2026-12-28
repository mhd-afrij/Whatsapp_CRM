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
    <section className="rounded-xl border border-[#1C2733] bg-[#111820] p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-sm font-semibold text-[#EAF0F6]">
          Pipeline & Lead Sources
        </h2>

        <div
          role="tablist"
          aria-label="Pipeline chart view"
          className="inline-flex rounded-lg border border-[#1C2733] bg-[#0A0F14] p-0.5 text-xs"
        >
          {(
            [
              { id: "stages", label: "By Stage" },
              { id: "sources", label: "By Source" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                tab === item.id
                  ? "bg-[#16202A] text-[#1FD19A]"
                  : "text-[#93A1B0] hover:text-[#EAF0F6]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {chartData.length === 0 ? (
        <div className="mt-3 flex h-[210px] items-center justify-center rounded-lg border border-dashed border-[#1C2733] bg-[#0A0F14] text-xs text-[#93A1B0]">
          No pipeline or lead data in this view.
        </div>
      ) : (
        <div className="mt-3 h-[210px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
            >
              <CartesianGrid stroke="#1C2733" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fill: "#93A1B0", fontSize: 11 }}
                axisLine={{ stroke: "#1C2733" }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: "#93A1B0", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: "rgba(31, 209, 154, 0.06)" }}
                contentStyle={{
                  backgroundColor: "#0A0F14",
                  borderColor: "#1C2733",
                  borderRadius: "10px",
                  color: "#EAF0F6",
                  fontSize: "12px",
                }}
              />
              <Bar
                dataKey="count"
                name="Leads"
                fill="#1FD19A"
                radius={[5, 5, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
