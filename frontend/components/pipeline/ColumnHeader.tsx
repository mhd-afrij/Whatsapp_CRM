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
    <div className="border-b border-[#222D38] px-3.5 py-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            style={{ backgroundColor: stage.dotColor }}
            className="size-2.5 shrink-0 rounded-full"
          />
          <h2 className="truncate text-sm font-semibold text-[#EAF0F6]">
            {stage.name}
          </h2>
        </div>
        <span
          aria-label={`${totalCount} leads`}
          className="rounded-[8px] border border-[#222D38] bg-[#0A0F14] px-2 py-0.5 text-xs font-medium text-[#93A1B0] tabular-nums"
        >
          {totalCount}
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between text-xs text-[#93A1B0] tabular-nums">
        <span>{formatCurrencyCompact(totalValue)}</span>
        <span>{stage.probability}% probability</span>
      </div>
    </div>
  );
}
