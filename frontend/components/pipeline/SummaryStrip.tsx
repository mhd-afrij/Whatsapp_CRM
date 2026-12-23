"use client";

import * as React from "react";
import {
  STAGES,
  formatCurrencyCompact,
  type ColumnsMap,
  type PipelineLead,
} from "@/lib/pipeline-data";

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
          className="rounded-[12px] border border-[#222D38] bg-[#111820] px-4 py-3"
        >
          <p className="text-xs font-medium text-[#93A1B0]">{tile.label}</p>
          <p className="mt-1 text-xl font-semibold tracking-tight text-[#EAF0F6] tabular-nums">
            {tile.value}
          </p>
          <p className="mt-0.5 text-[11px] text-[#93A1B0]">{tile.caption}</p>
        </div>
      ))}
    </section>
  );
}
