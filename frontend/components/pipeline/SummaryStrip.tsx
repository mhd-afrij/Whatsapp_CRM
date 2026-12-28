"use client";

import * as React from "react";
import {
  STAGES,
  formatCurrencyCompact,
  type ColumnsMap,
  type PipelineLead,
} from "@/lib/pipeline-data";
import { cn } from "@/lib/utils";

export function SummaryStrip({
  leadsById,
  columns,
}: {
  leadsById: Record<string, PipelineLead>;
  columns: ColumnsMap;
}) {
  const stats = React.useMemo(() => {
    let openValue = 0;
    let openCount = 0;
    let weightedForecast = 0;
    let highPriorityOpen = 0;
    let wonValue = 0;
    let wonCount = 0;

    for (const stage of STAGES) {
      for (const id of columns[stage.id]) {
        const lead = leadsById[id];
        if (!lead) continue;
        weightedForecast += (lead.value * stage.probability) / 100;
        if (stage.id === "won") {
          wonValue += lead.value;
          wonCount += 1;
        } else {
          openValue += lead.value;
          openCount += 1;
          if (lead.priority === "High") {
            highPriorityOpen += 1;
          }
        }
      }
    }

    return {
      openValue,
      openCount,
      weightedForecast,
      highPriorityOpen,
      wonValue,
      wonCount,
    };
  }, [columns, leadsById]);

  const tiles = [
    {
      label: "Open pipeline",
      value: formatCurrencyCompact(stats.openValue),
      caption: `${stats.openCount} active ${stats.openCount === 1 ? "lead" : "leads"}`,
    },
    {
      label: "Weighted forecast",
      value: formatCurrencyCompact(stats.weightedForecast),
      caption: "Value × stage probability",
    },
    {
      label: "High priority",
      value: String(stats.highPriorityOpen),
      caption: "Open high-priority leads",
    },
    {
      label: "Won",
      value: formatCurrencyCompact(stats.wonValue),
      caption: `${stats.wonCount} closed ${stats.wonCount === 1 ? "deal" : "deals"}`,
    },
  ];

  return (
    <section
      aria-label="Pipeline summary"
      className="grid grid-cols-2 gap-3 lg:grid-cols-4"
    >
      {tiles.map((tile) => (
        <div
          key={tile.label}
          className="relative overflow-hidden rounded-[14px] border border-[#1C2733] bg-gradient-to-b from-[#141E28] to-[#0F161E] px-4 py-3.5"
        >
          <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#93A1B0]">
            {tile.label}
          </p>
          <p
            className={cn(
              "mt-1.5 text-2xl font-semibold tracking-tight tabular-nums",
              tile.label === "Won" ? "text-[#1FD19A]" : "text-[#EAF0F6]",
              tile.label === "High priority" &&
                stats.highPriorityOpen > 0 &&
                "text-[#FF8A8F]",
            )}
          >
            {tile.value}
          </p>
          <p className="mt-1 text-[11px] text-[#93A1B0]">{tile.caption}</p>
        </div>
      ))}
    </section>
  );
}
