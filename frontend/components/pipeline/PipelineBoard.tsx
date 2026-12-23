"use client";

import * as React from "react";
import {
  STAGES,
  STAGE_MAP,
  findLeadStage,
  type ColumnsMap,
  type PipelineLead,
  type StageId,
} from "@/lib/pipeline-data";
import {
  computeAutoScrollDelta,
  computeCommitIndex,
  computePlaceholderIndex,
  prefersReducedMotion,
} from "@/lib/pipeline-dnd";
import { Column } from "@/components/pipeline/Column";
import {
  DragLayer,
  type FloatingCopyState,
} from "@/components/pipeline/DragLayer";

interface PendingDrag {
  leadId: string;
  sourceStage: StageId;
  startX: number;
  startY: number;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
  sourceIndex: number;
}

interface PlaceholderState {
  stageId: StageId;
  index: number;
}

export function PipelineBoard({
  leadsById,
  columns,
  visibleColumns,
  announcement,
  onSelectLead,
  onMoveLead,
  onReorderLead,
  onAdvanceLead,
  onAddLead,
}: {
  leadsById: Record<string, PipelineLead>;
  columns: ColumnsMap;
  visibleColumns: ColumnsMap;
  announcement: string;
  onSelectLead?: (leadId: string) => void;
  onMoveLead: (leadId: string, stage: StageId, index: number) => Promise<void>;
  onReorderLead: (leadId: string, index: number) => Promise<void>;
  onAdvanceLead: (leadId: string) => Promise<void>;
  onAddLead: (
    stageId: StageId,
    data: { title: string; company: string; value: number },
  ) => Promise<{ ok: boolean; id?: string }>;
}) {
  const boardRef = React.useRef<HTMLDivElement>(null);
  const cardRefs = React.useRef<Map<string, HTMLDivElement>>(new Map());
  const listRefs = React.useRef<Map<StageId, HTMLDivElement>>(new Map());

  const prevRectsRef = React.useRef<Map<string, DOMRect>>(new Map());
  const prevMountedIdsRef = React.useRef<Set<string>>(new Set());

  const pendingRef = React.useRef<PendingDrag | null>(null);
  const activeDragRef = React.useRef<PendingDrag | null>(null);
  const pointerPosRef = React.useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const rafScrollRef = React.useRef<number | null>(null);
  const glideTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const justDraggedRef = React.useRef(false);

  const [draggingLeadId, setDraggingLeadId] = React.useState<string | null>(
    null,
  );
  const [placeholder, setPlaceholder] =
    React.useState<PlaceholderState | null>(null);
  const [floating, setFloating] = React.useState<FloatingCopyState | null>(
    null,
  );
  const [justAddedId, setJustAddedId] = React.useState<string | null>(null);

  const registerCardRef = React.useCallback(
    (leadId: string, el: HTMLDivElement | null) => {
      if (el) {
        cardRefs.current.set(leadId, el);
      } else {
        cardRefs.current.delete(leadId);
      }
    },
    [],
  );

  const registerListRef = React.useCallback(
    (stageId: StageId, el: HTMLDivElement | null) => {
      if (el) {
        listRefs.current.set(stageId, el);
      } else {
        listRefs.current.delete(stageId);
      }
    },
    [],
  );

  const capturePositions = React.useCallback(() => {
    const map = new Map<string, DOMRect>();
    cardRefs.current.forEach((el, id) => {
      if (el.isConnected) {
        map.set(id, el.getBoundingClientRect());
      }
    });
    prevRectsRef.current = map;
  }, []);

  // FLIP animation after DOM updates (skipping newly added cards and reduced-motion)
  React.useLayoutEffect(() => {
    const reduced = prefersReducedMotion();
    const currentMounted = new Set<string>();
    cardRefs.current.forEach((el, id) => {
      if (el.isConnected) currentMounted.add(id);
    });

    if (!reduced && prevRectsRef.current.size > 0) {
      cardRefs.current.forEach((el, id) => {
        if (!el.isConnected || id === draggingLeadId) return;
        if (!prevMountedIdsRef.current.has(id)) return; // Do not animate newly appeared cards
        const prev = prevRectsRef.current.get(id);
        if (!prev) return;
        const next = el.getBoundingClientRect();
        const dx = prev.left - next.left;
        const dy = prev.top - next.top;
        if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;

        el.style.transition = "none";
        el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
        requestAnimationFrame(() => {
          if (!el.isConnected) return;
          el.style.transition =
            "transform 200ms cubic-bezier(0.22, 1, 0.36, 1)";
          el.style.transform = "translate3d(0, 0, 0)";
        });
      });
    }

    prevMountedIdsRef.current = currentMounted;
    capturePositions();
  }, [visibleColumns, placeholder, draggingLeadId, capturePositions]);

  const stopAutoScroll = React.useCallback(() => {
    if (rafScrollRef.current !== null) {
      cancelAnimationFrame(rafScrollRef.current);
      rafScrollRef.current = null;
    }
  }, []);

  const findHoveredStage = React.useCallback(
    (clientX: number, clientY: number): StageId | null => {
      for (const stage of STAGES) {
        const listEl = listRefs.current.get(stage.id);
        if (!listEl) continue;
        const rect = listEl.getBoundingClientRect();
        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top - 48 &&
          clientY <= rect.bottom + 48
        ) {
          return stage.id;
        }
      }
      return null;
    },
    [],
  );

  const updatePlaceholderForPointer = React.useCallback(
    (clientX: number, clientY: number, dragId: string) => {
      const stageId = findHoveredStage(clientX, clientY);
      if (!stageId) {
        setPlaceholder((prev) => (prev === null ? null : null));
        return;
      }
      const visIds = visibleColumns[stageId].filter((id) => id !== dragId);
      const midpoints: number[] = [];
      for (const id of visIds) {
        const el = cardRefs.current.get(id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        midpoints.push(rect.top + rect.height / 2);
      }
      const nextIdx = computePlaceholderIndex(midpoints, clientY);
      setPlaceholder((prev) => {
        if (prev && prev.stageId === stageId && prev.index === nextIdx) {
          return prev;
        }
        capturePositions();
        return { stageId, index: nextIdx };
      });
    },
    [capturePositions, findHoveredStage, visibleColumns],
  );

  const startAutoScrollLoop = React.useCallback(() => {
    stopAutoScroll();
    const tick = () => {
      if (!activeDragRef.current) return;
      const { x, y } = pointerPosRef.current;

      const boardEl = boardRef.current;
      if (boardEl) {
        const bRect = boardEl.getBoundingClientRect();
        const dx = computeAutoScrollDelta({
          pointerCoord: x,
          containerStart: bRect.left,
          containerEnd: bRect.right,
          edgeThreshold: 80,
          maxSpeedPx: 14,
        });
        if (dx !== 0) {
          boardEl.scrollLeft += dx;
        }
      }

      const stageId = findHoveredStage(x, y);
      if (stageId) {
        const listEl = listRefs.current.get(stageId);
        if (listEl) {
          const lRect = listEl.getBoundingClientRect();
          const dy = computeAutoScrollDelta({
            pointerCoord: y,
            containerStart: lRect.top,
            containerEnd: lRect.bottom,
            edgeThreshold: 48,
            maxSpeedPx: 10,
          });
          if (dy !== 0) {
            listEl.scrollTop += dy;
          }
        }
      }

      rafScrollRef.current = requestAnimationFrame(tick);
    };
    rafScrollRef.current = requestAnimationFrame(tick);
  }, [findHoveredStage, stopAutoScroll]);

  const cleanupDragGlobals = React.useCallback(() => {
    stopAutoScroll();
    if (typeof document !== "undefined") {
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    }
  }, [stopAutoScroll]);

  React.useEffect(() => {
    return () => {
      cleanupDragGlobals();
      if (glideTimerRef.current) clearTimeout(glideTimerRef.current);
    };
  }, [cleanupDragGlobals]);

  const handleCardPointerDown = React.useCallback(
    (
      leadId: string,
      stageId: StageId,
      e: React.PointerEvent<HTMLDivElement>,
    ) => {
      if (e.button !== 0) return;
      const targetEl = e.currentTarget;
      const rect = targetEl.getBoundingClientRect();
      const visIdx = visibleColumns[stageId].indexOf(leadId);
      pendingRef.current = {
        leadId,
        sourceStage: stageId,
        startX: e.clientX,
        startY: e.clientY,
        offsetX: e.clientX - rect.left,
        offsetY: e.clientY - rect.top,
        width: rect.width,
        height: rect.height,
        sourceIndex: visIdx >= 0 ? visIdx : 0,
      };
      pointerPosRef.current = { x: e.clientX, y: e.clientY };
    },
    [visibleColumns],
  );

  React.useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      pointerPosRef.current = { x: e.clientX, y: e.clientY };

      if (!activeDragRef.current && pendingRef.current) {
        const dx = e.clientX - pendingRef.current.startX;
        const dy = e.clientY - pendingRef.current.startY;
        if (Math.hypot(dx, dy) < 6) return;

        const drag = pendingRef.current;
        const lead = leadsById[drag.leadId];
        if (!lead) {
          pendingRef.current = null;
          return;
        }
        activeDragRef.current = drag;
        justDraggedRef.current = true;
        pendingRef.current = null;
        capturePositions();

        document.body.style.userSelect = "none";
        document.body.style.cursor = "grabbing";

        setDraggingLeadId(drag.leadId);
        setPlaceholder({ stageId: drag.sourceStage, index: drag.sourceIndex });
        setFloating({
          lead,
          stageId: drag.sourceStage,
          stageName: STAGE_MAP[drag.sourceStage].name,
          x: e.clientX - drag.offsetX,
          y: e.clientY - drag.offsetY,
          width: drag.width,
          height: drag.height,
          gliding: false,
        });
        startAutoScrollLoop();
        return;
      }

      if (activeDragRef.current) {
        const drag = activeDragRef.current;
        setFloating((prev) =>
          prev
            ? {
                ...prev,
                x: e.clientX - drag.offsetX,
                y: e.clientY - drag.offsetY,
              }
            : null,
        );
        updatePlaceholderForPointer(e.clientX, e.clientY, drag.leadId);
      }
    };

    const finishDrag = (cancelled: boolean) => {
      pendingRef.current = null;
      const drag = activeDragRef.current;
      if (!drag) return;
      activeDragRef.current = null;
      cleanupDragGlobals();
      setTimeout(() => {
        justDraggedRef.current = false;
      }, 100);

      const hoveredStage = cancelled
        ? null
        : findHoveredStage(pointerPosRef.current.x, pointerPosRef.current.y);

      const currentPlaceholder = placeholder;
      if (!hoveredStage || !currentPlaceholder) {
        setFloating(null);
        setPlaceholder(null);
        setDraggingLeadId(null);
        return;
      }

      const targetStage = currentPlaceholder.stageId;
      const commitIdx = computeCommitIndex({
        fullTargetIds: columns[targetStage],
        visibleTargetIds: visibleColumns[targetStage],
        dragId: drag.leadId,
        visibleInsertIndex: currentPlaceholder.index,
      });

      const placeholderEl = document.querySelector<HTMLElement>(
        '[data-drag-placeholder="true"]',
      );
      const reduced = prefersReducedMotion();

      const commitAndClear = () => {
        capturePositions();
        void onMoveLead(drag.leadId, targetStage, commitIdx);
        setFloating(null);
        setPlaceholder(null);
        setDraggingLeadId(null);
      };

      if (placeholderEl && !reduced) {
        const destRect = placeholderEl.getBoundingClientRect();
        setFloating((prev) =>
          prev
            ? {
                ...prev,
                x: destRect.left,
                y: destRect.top,
                gliding: true,
              }
            : null,
        );
        glideTimerRef.current = setTimeout(commitAndClear, 200);
      } else {
        commitAndClear();
      }
    };

    const onUp = () => finishDrag(false);
    const onCancel = () => finishDrag(true);

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
    };
  }, [
    capturePositions,
    cleanupDragGlobals,
    columns,
    findHoveredStage,
    leadsById,
    onMoveLead,
    placeholder,
    startAutoScrollLoop,
    updatePlaceholderForPointer,
    visibleColumns,
  ]);

  const handleAdvance = React.useCallback(
    (leadId: string) => {
      capturePositions();
      void onAdvanceLead(leadId);
    },
    [capturePositions, onAdvanceLead],
  );

  const handleKeyMove = React.useCallback(
    (leadId: string, direction: "left" | "right" | "up" | "down") => {
      const stageId = findLeadStage(columns, leadId);
      if (!stageId) return;
      const stageIdx = STAGES.findIndex((s) => s.id === stageId);
      capturePositions();

      if (direction === "left" || direction === "right") {
        const nextStageIdx =
          direction === "left" ? stageIdx - 1 : stageIdx + 1;
        const targetStage = STAGES[nextStageIdx];
        if (!targetStage) return;
        void onMoveLead(
          leadId,
          targetStage.id,
          columns[targetStage.id].length,
        ).then(() => {
          requestAnimationFrame(() => {
            cardRefs.current.get(leadId)?.focus();
          });
        });
        return;
      }

      const visList = visibleColumns[stageId];
      const visIdx = visList.indexOf(leadId);
      if (visIdx === -1) return;
      const nextVisIdx =
        direction === "up"
          ? Math.max(0, visIdx - 1)
          : Math.min(visList.length - 1, visIdx + 1);
      if (nextVisIdx === visIdx) return;

      const targetId = visList[nextVisIdx]!;
      const fullIdx = columns[stageId].indexOf(targetId);
      if (fullIdx === -1) return;
      void onReorderLead(leadId, fullIdx).then(() => {
        requestAnimationFrame(() => {
          cardRefs.current.get(leadId)?.focus();
        });
      });
    },
    [capturePositions, columns, onMoveLead, onReorderLead, visibleColumns],
  );

  const handleAddInColumn = React.useCallback(
    (
      stageId: StageId,
      data: { title: string; company: string; value: number },
    ) => {
      void onAddLead(stageId, data).then((res) => {
        if (res.ok && res.id) {
          setJustAddedId(res.id);
          setTimeout(() => setJustAddedId(null), 300);
        }
      });
    },
    [onAddLead],
  );

  const activeDragHeight = floating?.height ?? 120;

  return (
    <>
      <div
        role="region"
        aria-label="Sales pipeline board"
        ref={boardRef}
        className="flex min-h-0 flex-1 snap-x snap-mandatory gap-4 overflow-x-auto pb-2"
      >
        {STAGES.map((stage) => (
          <Column
            key={stage.id}
            stage={stage}
            fullIds={columns[stage.id]}
            visibleIds={visibleColumns[stage.id]}
            leadsById={leadsById}
            isDropTarget={placeholder?.stageId === stage.id}
            draggingLeadId={draggingLeadId}
            placeholderIndex={
              placeholder?.stageId === stage.id ? placeholder.index : null
            }
            placeholderHeight={activeDragHeight}
            justAddedId={justAddedId}
            onCardPointerDown={handleCardPointerDown}
            onSelectLead={(id) => {
              if (justDraggedRef.current) return;
              onSelectLead?.(id);
            }}
            onAdvanceLead={handleAdvance}
            onKeyMove={handleKeyMove}
            onAddLead={handleAddInColumn}
            registerCardRef={registerCardRef}
            registerListRef={registerListRef}
          />
        ))}
      </div>

      <DragLayer
        floating={floating}
        reducedMotion={prefersReducedMotion()}
      />

      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </div>
    </>
  );
}
