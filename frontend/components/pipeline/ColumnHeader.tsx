"use client";

import { formatCurrencyCompact, type PipelineStage } from "@/lib/pipeline-data";

export function ColumnHeader({
  stage,
  totalCount,
  totalValue,
}: {
  stage: PipelineStage;
  totalCount: number;
  totalValue: number;
}) {
  return (
    <div className="relative border-b border-[#1C2733] px-4 pb-3.5 pt-4">
      <span
        aria-hidden="true"
        style={{ backgroundColor: stage.dotColor }}
        className="absolute inset-x-px top-px h-[3px] rounded-t-[11px] opacity-90"
      />

      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            style={{ backgroundColor: stage.dotColor }}
            className="size-2 shrink-0 rounded-full"
          />
          <h2 className="truncate text-[13px] font-semibold tracking-tight text-[#EAF0F6]">
            {stage.name}
          </h2>
        </div>
        <span
          aria-label={`${totalCount} leads`}
          className="min-w-[24px] rounded-full bg-[#1A2530] px-2 py-0.5 text-center text-[11px] font-semibold text-[#C9D3DE] tabular-nums"
        >
          {totalCount}
        </span>
      </div>

      <div className="mt-2.5 flex items-baseline justify-between gap-2 tabular-nums">
        <span className="text-base font-semibold tracking-tight text-[#EAF0F6]">
          {formatCurrencyCompact(totalValue)}
        </span>
        <span className="text-[11px] text-[#93A1B0]">
          {stage.probability}% probability
        </span>
      </div>

      <div
        aria-hidden="true"
        className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-[#1A2530]"
      >
        <div
          style={{
            width: `${Math.min(100, Math.max(0, stage.probability))}%`,
            backgroundColor: stage.dotColor,
          }}
          className="h-full rounded-full opacity-70 transition-[width] duration-300"
        />
      </div>
    </div>
  );
}
