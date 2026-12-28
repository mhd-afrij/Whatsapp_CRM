"use client";

import * as React from "react";
import type { PipelineLead, PipelineStage, StageId } from "@/lib/pipeline-data";
import { AddLeadForm } from "@/components/pipeline/AddLeadForm";
import { ColumnHeader } from "@/components/pipeline/ColumnHeader";
import { LeadCard } from "@/components/pipeline/LeadCard";
import { DragPlaceholder } from "@/components/pipeline/DragLayer";
import { cn } from "@/lib/utils";

export function Column({
  stage,
  fullIds,
  visibleIds,
  leadsById,
  isDropTarget,
  draggingLeadId,
  placeholderIndex,
  placeholderHeight,
  justAddedId,
  onCardPointerDown,
  onSelectLead,
  onAdvanceLead,
  onKeyMove,
  onAddLead,
  registerCardRef,
  registerListRef,
}: {
  stage: PipelineStage;
  fullIds: string[];
  visibleIds: string[];
  leadsById: Record<string, PipelineLead>;
  isDropTarget: boolean;
  draggingLeadId: string | null;
  placeholderIndex: number | null;
  placeholderHeight: number;
  justAddedId: string | null;
  onCardPointerDown: (
    leadId: string,
    stageId: StageId,
    e: React.PointerEvent<HTMLDivElement>,
  ) => void;
  onSelectLead?: (leadId: string) => void;
  onAdvanceLead: (leadId: string) => void;
  onKeyMove: (
    leadId: string,
    direction: "left" | "right" | "up" | "down",
  ) => void;
  onAddLead: (
    stageId: StageId,
    data: { title: string; company: string; value: number },
  ) => void;
  registerCardRef: (leadId: string, el: HTMLDivElement | null) => void;
  registerListRef: (stageId: StageId, el: HTMLDivElement | null) => void;
}) {
  const [adding, setAdding] = React.useState(false);

  const totalValue = React.useMemo(() => {
    let sum = 0;
    for (const id of fullIds) {
      sum += leadsById[id]?.value ?? 0;
    }
    return sum;
  }, [fullIds, leadsById]);

  const renderedIds = React.useMemo(
    () => visibleIds.filter((id) => id !== draggingLeadId),
    [draggingLeadId, visibleIds],
  );

  return (
    <section
      role="group"
      aria-label={`${stage.name} (${fullIds.length})`}
      data-stage-id={stage.id}
      className={cn(
        "flex h-full w-[300px] shrink-0 snap-start flex-col rounded-[14px] border bg-[#0D141B] transition-[border-color,box-shadow,background-color] duration-200",
        isDropTarget
          ? "border-[#1FD19A]/70 bg-[#1FD19A]/[0.035] shadow-[0_0_0_4px_rgba(31,209,154,0.08)]"
          : "border-[#1C2733]",
      )}
    >
      <ColumnHeader
        stage={stage}
        totalCount={fullIds.length}
        totalValue={totalValue}
      />

      <div
        ref={(el) => registerListRef(stage.id, el)}
        data-card-list={stage.id}
        className="flex min-h-[140px] flex-1 flex-col gap-2.5 overflow-y-auto p-3 [scrollbar-color:#223040_transparent] [scrollbar-width:thin]"
      >
        {renderedIds.length === 0 && placeholderIndex === null && (
          <div className="flex flex-1 items-center justify-center rounded-[12px] border border-dashed border-[#243140] px-3 py-8 text-center text-xs leading-5 text-[#6F7F90]">
            No leads in this stage
          </div>
        )}

        {renderedIds.map((id, idx) => {
          const lead = leadsById[id];
          if (!lead) return null;
          return (
            <React.Fragment key={id}>
              {placeholderIndex === idx && (
                <DragPlaceholder height={placeholderHeight} />
              )}
              <LeadCard
                lead={lead}
                stageId={stage.id}
                stageName={stage.name}
                isHiddenForDrag={draggingLeadId === id}
                isJustAdded={justAddedId === id}
                cardRef={(el) => registerCardRef(id, el)}
                onPointerDown={(e) => onCardPointerDown(id, stage.id, e)}
                onSelect={onSelectLead}
                onAdvance={onAdvanceLead}
                onKeyMove={onKeyMove}
              />
            </React.Fragment>
          );
        })}

        {placeholderIndex !== null &&
          placeholderIndex >= renderedIds.length && (
            <DragPlaceholder height={placeholderHeight} />
          )}
      </div>

      <div className="border-t border-[#1C2733] p-3">
        {adding ? (
          <AddLeadForm
            stageName={stage.name}
            onSubmit={(data) => {
              onAddLead(stage.id, data);
              setAdding(false);
            }}
            onCancel={() => setAdding(false)}
          />
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="flex w-full items-center justify-center gap-1 rounded-[10px] px-3 py-2 text-xs font-medium text-[#93A1B0] transition-colors hover:bg-[#1FD19A]/[0.06] hover:text-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
          >
            + Add lead
          </button>
        )}
      </div>
    </section>
  );
}
