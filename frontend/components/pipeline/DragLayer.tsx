"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import type { PipelineLead, StageId } from "@/lib/pipeline-data";
import { LeadCard } from "@/components/pipeline/LeadCard";

export function DragPlaceholder({ height }: { height: number }) {
  return (
    <div
      data-drag-placeholder="true"
      aria-hidden="true"
      style={{ height: `${Math.max(88, Math.round(height))}px` }}
      className="w-full shrink-0 rounded-[12px] border border-dashed border-[#1FD19A]/70 bg-[#1FD19A]/[0.07]"
    />
  );
}

export interface FloatingCopyState {
  lead: PipelineLead;
  stageId: StageId;
  stageName: string;
  x: number;
  y: number;
  width: number;
  height: number;
  gliding: boolean;
}

export function DragLayer({
  floating,
  reducedMotion,
}: {
  floating: FloatingCopyState | null;
  reducedMotion: boolean;
}) {
  if (!floating || typeof document === "undefined") return null;

  return createPortal(
    <div
      aria-hidden="true"
      data-drag-floating="true"
      style={{
        position: "fixed",
        left: 0,
        top: 0,
        width: `${floating.width}px`,
        transform: `translate3d(${floating.x}px, ${floating.y}px, 0) rotate(${
          floating.gliding ? "0deg" : "1.5deg"
        })`,
        transition:
          floating.gliding && !reducedMotion
            ? "transform 200ms cubic-bezier(0.22, 1, 0.36, 1)"
            : "none",
        pointerEvents: "none",
        zIndex: 60,
      }}
      className="rounded-[12px] ring-2 ring-[#1FD19A] shadow-[0_22px_48px_rgba(0,0,0,0.65)]"
    >
      <LeadCard
        lead={floating.lead}
        stageId={floating.stageId}
        stageName={floating.stageName}
      />
    </div>,
    document.body,
  );
}
