"use client";

import * as React from "react";
import {
  formatCurrencyAnnual,
  getInitials,
  getNextStage,
  type LeadPriority,
  type PipelineLead,
  type StageId,
} from "@/lib/pipeline-data";
import { cn } from "@/lib/utils";

const PRIORITY_STYLES: Record<LeadPriority, string> = {
  High: "border-[#FF8A8F]/45 bg-[#FF8A8F]/10 text-[#FF8A8F]",
  Medium: "border-[#F5A524]/45 bg-[#F5A524]/10 text-[#F5A524]",
  Normal: "border-[#344453] bg-[#16202A] text-[#93A1B0]",
};

export function LeadCard({
  lead,
  stageId,
  stageName,
  isHiddenForDrag,
  isJustAdded,
  onPointerDown,
  onSelect,
  onAdvance,
  onKeyMove,
  cardRef,
}: {
  lead: PipelineLead;
  stageId: StageId;
  stageName: string;
  isHiddenForDrag?: boolean;
  isJustAdded?: boolean;
  onPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onSelect?: (leadId: string) => void;
  onAdvance?: (leadId: string) => void;
  onKeyMove?: (
    leadId: string,
    direction: "left" | "right" | "up" | "down",
  ) => void;
  cardRef?: (el: HTMLDivElement | null) => void;
}) {
  const nextStage = getNextStage(stageId);
  const formattedValue = formatCurrencyAnnual(lead.value);
  const accessibleName = `${lead.title}, ${lead.company}, ${formattedValue}, stage ${stageName}`;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" && !e.altKey) {
      e.preventDefault();
      onSelect?.(lead.id);
      return;
    }
    if (!e.altKey || !onKeyMove) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      onKeyMove(lead.id, "left");
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      onKeyMove(lead.id, "right");
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      onKeyMove(lead.id, "up");
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      onKeyMove(lead.id, "down");
    }
  };

  return (
    <div
      ref={cardRef}
      data-lead-id={lead.id}
      tabIndex={0}
      role="article"
      aria-label={accessibleName}
      onPointerDown={onPointerDown}
      onClick={() => onSelect?.(lead.id)}
      onKeyDown={handleKeyDown}
      className={cn(
        "group relative cursor-grab select-none rounded-[12px] border border-[#1C2733] bg-[#0D141B] p-3.5 text-left outline-none",
        "transition-[border-color,box-shadow,transform] duration-200 ease-out",
        "hover:-translate-y-px hover:border-[#2E3D4C] hover:bg-[#101922] hover:shadow-[0_10px_24px_rgba(0,0,0,0.45)]",
        "active:cursor-grabbing",
        "focus-visible:border-[#1FD19A] focus-visible:ring-2 focus-visible:ring-[#1FD19A]/70",
        isHiddenForDrag && "hidden",
        isJustAdded && "animate-in fade-in-0 zoom-in-95 duration-200",
      )}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium",
            PRIORITY_STYLES[lead.priority],
          )}
        >
          <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
          {lead.priority}
        </span>
        <span className="truncate rounded-full border border-[#1C2733] bg-[#111820] px-2 py-0.5 text-[11px] text-[#93A1B0]">
          {lead.tag}
        </span>
      </div>

      <h3
        title={lead.title}
        className="line-clamp-2 text-[14px] font-semibold leading-snug text-[#EAF0F6]"
      >
        {lead.title}
      </h3>
      <p className="mt-1 truncate text-xs text-[#93A1B0]">{lead.company}</p>

      <p className="mt-3 text-[15px] font-semibold tracking-tight text-[#1FD19A] tabular-nums">
        {formattedValue}
      </p>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#1C2733] pt-3">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className="flex size-6 shrink-0 items-center justify-center rounded-full border border-[#344453] bg-[#16202A] text-[10px] font-semibold text-[#EAF0F6]"
          >
            {getInitials(lead.owner)}
          </span>
          <span className="truncate text-xs text-[#93A1B0]">{lead.owner}</span>
        </div>

        {nextStage ? (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onAdvance?.(lead.id);
            }}
            className="shrink-0 rounded-[8px] border border-[#222D38] bg-[#111820] px-2 py-1 text-[11px] font-medium text-[#EAF0F6] transition-colors hover:border-[#1FD19A]/50 hover:text-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
          >
            Next: {nextStage.name} →
          </button>
        ) : (
          <span className="shrink-0 rounded-[8px] border border-[#1FD19A]/30 bg-[#1FD19A]/10 px-2 py-1 text-[11px] font-medium text-[#1FD19A]">
            Closed
          </span>
        )}
      </div>
    </div>
  );
}
