import type { ColumnsMap, StageId } from "@/lib/pipeline-data";

/**
 * Given the vertical midpoints of visible cards in a column list and the
 * pointer's Y coordinate, returns the insertion index (0..midpoints.length).
 * Inserts before the first card whose vertical midpoint is below pointerY.
 */
export function computePlaceholderIndex(
  cardMidpointsY: number[],
  pointerY: number,
): number {
  for (let i = 0; i < cardMidpointsY.length; i += 1) {
    if (pointerY < cardMidpointsY[i]!) {
      return i;
    }
  }
  return cardMidpointsY.length;
}

/**
 * Computes the commit index inside the full `columns[targetStage]` array
 * from the visible neighbour index, so active filters never reorder hidden leads.
 */
export function computeCommitIndex(params: {
  fullTargetIds: string[];
  visibleTargetIds: string[];
  dragId: string;
  visibleInsertIndex: number;
}): number {
  const cleanFull = params.fullTargetIds.filter((id) => id !== params.dragId);
  const cleanVisible = params.visibleTargetIds.filter(
    (id) => id !== params.dragId,
  );

  if (cleanVisible.length === 0) {
    return cleanFull.length;
  }

  const clampedVisIdx = Math.max(
    0,
    Math.min(params.visibleInsertIndex, cleanVisible.length),
  );

  if (clampedVisIdx === 0) {
    const firstVisibleId = cleanVisible[0]!;
    const idx = cleanFull.indexOf(firstVisibleId);
    return idx === -1 ? 0 : idx;
  }

  if (clampedVisIdx >= cleanVisible.length) {
    const lastVisibleId = cleanVisible[cleanVisible.length - 1]!;
    const idx = cleanFull.indexOf(lastVisibleId);
    return idx === -1 ? cleanFull.length : idx + 1;
  }

  const nextVisibleId = cleanVisible[clampedVisIdx]!;
  const idx = cleanFull.indexOf(nextVisibleId);
  return idx === -1 ? cleanFull.length : idx;
}

/**
 * Applies a move/reorder immutably across ColumnsMap.
 */
export function applyColumnMove(
  columns: ColumnsMap,
  leadId: string,
  fromStage: StageId,
  toStage: StageId,
  targetIndex: number,
): ColumnsMap {
  const next: ColumnsMap = {
    new: [...columns.new],
    contacted: [...columns.contacted],
    qualified: [...columns.qualified],
    proposal_sent: [...columns.proposal_sent],
    negotiation: [...columns.negotiation],
    won: [...columns.won],
  };

  next[fromStage] = next[fromStage].filter((id) => id !== leadId);
  const dest = next[toStage].filter((id) => id !== leadId);
  const clamped = Math.max(0, Math.min(targetIndex, dest.length));
  dest.splice(clamped, 0, leadId);
  next[toStage] = dest;
  return next;
}

export function computeAutoScrollDelta(params: {
  pointerCoord: number;
  containerStart: number;
  containerEnd: number;
  edgeThreshold: number;
  maxSpeedPx: number;
}): number {
  const distStart = params.pointerCoord - params.containerStart;
  const distEnd = params.containerEnd - params.pointerCoord;
  if (distStart >= 0 && distStart < params.edgeThreshold) {
    const ratio = 1 - distStart / params.edgeThreshold;
    return -Math.ceil(ratio * params.maxSpeedPx);
  }
  if (distEnd >= 0 && distEnd < params.edgeThreshold) {
    const ratio = 1 - distEnd / params.edgeThreshold;
    return Math.ceil(ratio * params.maxSpeedPx);
  }
  return 0;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
