"use client";

import * as React from "react";
import type { CrmLead } from "@whatsapp-crm/shared";
import { apiRequest } from "@/lib/api";
import {
  MOCK_PIPELINE_LEADS,
  STAGE_MAP,
  buildColumnsFromLeads,
  emptyColumns,
  findLeadStage,
  formatCurrencyAnnual,
  getNextStage,
  mapCrmLeadToPipelineLead,
  type ColumnsMap,
  type LeadPriority,
  type PipelineAuditEntry,
  type PipelineLead,
  type StageId,
} from "@/lib/pipeline-data";
import { applyColumnMove } from "@/lib/pipeline-dnd";

export interface UndoState {
  leadId: string;
  leadTitle: string;
  fromStage: StageId;
  fromIndex: number;
  toStage: StageId;
  toIndex: number;
}

export interface ErrorToastState {
  message: string;
  retry?: () => void;
}

export function usePipelineStore(options?: {
  currentUser?: string;
  useMockFallback?: boolean;
}) {
  const currentUser = options?.currentUser ?? "MBM Afrij";
  const useMockFallback = options?.useMockFallback ?? true;

  const initial = React.useMemo(
    () => buildColumnsFromLeads(MOCK_PIPELINE_LEADS),
    [],
  );

  const [leadsById, setLeadsById] = React.useState<
    Record<string, PipelineLead>
  >(initial.leadsById);
  const [columns, setColumns] = React.useState<ColumnsMap>(initial.columns);
  const [isLiveMode, setIsLiveMode] = React.useState(false);
  const [loading, setLoading] = React.useState(true);

  const [ownerFilter, setOwnerFilter] = React.useState<string>("all");
  const [searchQuery, setSearchQuery] = React.useState<string>("");

  const [undoState, setUndoState] = React.useState<UndoState | null>(null);
  const [errorToast, setErrorToast] = React.useState<ErrorToastState | null>(
    null,
  );
  const [auditLogs, setAuditLogs] = React.useState<PipelineAuditEntry[]>([]);
  const [announcement, setAnnouncement] = React.useState<string>("");

  const undoTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const commitMoveRef = React.useRef<
    (
      leadId: string,
      toStage: StageId,
      toIndex: number,
      recordUndo?: boolean,
    ) => Promise<void>
  >(async () => {});
  const addLeadRef = React.useRef<
    (
      stage: StageId,
      data: {
        title: string;
        company: string;
        value: number;
        priority?: LeadPriority;
        tag?: string;
        owner?: string;
      },
    ) => Promise<{ ok: boolean; id?: string }>
  >(async () => ({ ok: false }));

  const pushAudit = React.useCallback(
    (entry: Omit<PipelineAuditEntry, "id" | "timestamp">) => {
      setAuditLogs((prev) => [
        {
          ...entry,
          id: `pa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: new Date().toISOString(),
        },
        ...prev,
      ]);
    },
    [],
  );

  const scheduleUndoClear = React.useCallback((next: UndoState | null) => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoState(next);
    if (next) {
      undoTimerRef.current = setTimeout(() => {
        setUndoState(null);
        undoTimerRef.current = null;
      }, 5000);
    }
  }, []);

  React.useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  React.useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await apiRequest<{ items?: CrmLead[]; data?: CrmLead[] }>(
          "/api/v1/leads",
        );
        if (!active) return;
        const items = res.items ?? res.data ?? [];
        if (items.length > 0) {
          const built = buildColumnsFromLeads(
            items.map(mapCrmLeadToPipelineLead),
          );
          setLeadsById(built.leadsById);
          setColumns(built.columns);
          setIsLiveMode(true);
        } else if (useMockFallback) {
          const built = buildColumnsFromLeads(MOCK_PIPELINE_LEADS);
          setLeadsById(built.leadsById);
          setColumns(built.columns);
          setIsLiveMode(false);
        } else {
          setLeadsById({});
          setColumns(emptyColumns());
          setIsLiveMode(true);
        }
      } catch {
        if (!active) return;
        if (useMockFallback) {
          const built = buildColumnsFromLeads(MOCK_PIPELINE_LEADS);
          setLeadsById(built.leadsById);
          setColumns(built.columns);
          setIsLiveMode(false);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [useMockFallback]);

  const matchesFilter = React.useCallback(
    (lead: PipelineLead): boolean => {
      if (ownerFilter !== "all" && lead.owner !== ownerFilter) {
        return false;
      }
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        lead.title.toLowerCase().includes(q) ||
        lead.company.toLowerCase().includes(q) ||
        lead.tag.toLowerCase().includes(q) ||
        lead.owner.toLowerCase().includes(q)
      );
    },
    [ownerFilter, searchQuery],
  );

  const visibleColumns = React.useMemo<ColumnsMap>(() => {
    const out = emptyColumns();
    (Object.keys(columns) as StageId[]).forEach((stageId) => {
      out[stageId] = columns[stageId].filter((id) => {
        const lead = leadsById[id];
        return lead ? matchesFilter(lead) : false;
      });
    });
    return out;
  }, [columns, leadsById, matchesFilter]);

  const commitMove = React.useCallback(
    async (
      leadId: string,
      toStage: StageId,
      toIndex: number,
      recordUndo = true,
    ) => {
      const lead = leadsById[leadId];
      const fromStage = findLeadStage(columns, leadId);
      if (!lead || !fromStage) return;

      const fromIndex = columns[fromStage].indexOf(leadId);
      const prevColumns = columns;
      const nextColumns = applyColumnMove(
        columns,
        leadId,
        fromStage,
        toStage,
        toIndex,
      );
      const actualToIndex = nextColumns[toStage].indexOf(leadId);

      if (fromStage === toStage && fromIndex === actualToIndex) {
        return;
      }

      setColumns(nextColumns);
      setErrorToast(null);

      const stageName = STAGE_MAP[toStage].name;
      const pos = actualToIndex + 1;
      const totalInStage = nextColumns[toStage].length;
      setAnnouncement(
        `${lead.title} moved to position ${pos} of ${totalInStage} in ${stageName}`,
      );

      pushAudit({
        actor: currentUser,
        action: fromStage === toStage ? "Reordered lead" : "Moved lead",
        leadTitle: lead.title,
        fromStage: STAGE_MAP[fromStage].name,
        toStage: stageName,
      });

      if (recordUndo) {
        scheduleUndoClear({
          leadId,
          leadTitle: lead.title,
          fromStage,
          fromIndex,
          toStage,
          toIndex: actualToIndex,
        });
      }

      if (isLiveMode && fromStage !== toStage) {
        try {
          await apiRequest(`/api/v1/leads/${leadId}`, {
            method: "PATCH",
            body: JSON.stringify({ stage: STAGE_MAP[toStage].apiStage }),
          });
        } catch (err) {
          setColumns(prevColumns);
          scheduleUndoClear(null);
          const detail = err instanceof Error && err.message ? ` (${err.message})` : "";
          setErrorToast({
            message: `Failed to move "${lead.title}" to ${stageName}.${detail}`,
            retry: () => {
              void commitMoveRef.current(leadId, toStage, toIndex, recordUndo);
            },
          });
        }
      }
    },
    [
      columns,
      currentUser,
      isLiveMode,
      leadsById,
      pushAudit,
      scheduleUndoClear,
    ],
  );

  const moveLead = React.useCallback(
    (leadId: string, stage: StageId, index: number) =>
      commitMove(leadId, stage, index, true),
    [commitMove],
  );

  const reorderLead = React.useCallback(
    (leadId: string, index: number) => {
      const stage = findLeadStage(columns, leadId);
      if (!stage) return Promise.resolve();
      return commitMove(leadId, stage, index, true);
    },
    [columns, commitMove],
  );

  const advanceLead = React.useCallback(
    (leadId: string) => {
      const stage = findLeadStage(columns, leadId);
      if (!stage) return Promise.resolve();
      const next = getNextStage(stage);
      if (!next) return Promise.resolve();
      return commitMove(leadId, next.id, columns[next.id].length, true);
    },
    [columns, commitMove],
  );

  const undoLastMove = React.useCallback(async () => {
    if (!undoState) return;
    const snap = undoState;
    scheduleUndoClear(null);
    await commitMove(snap.leadId, snap.fromStage, snap.fromIndex, false);
  }, [commitMove, scheduleUndoClear, undoState]);

  const addLead = React.useCallback(
    async (
      stage: StageId,
      data: {
        title: string;
        company: string;
        value: number;
        priority?: LeadPriority;
        tag?: string;
        owner?: string;
      },
    ): Promise<{ ok: boolean; id?: string }> => {
      const title = data.title.trim();
      const company = data.company.trim();
      if (!title || !company) return { ok: false };

      const tempId = `lead-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const newLead: PipelineLead = {
        id: tempId,
        title,
        company,
        value: Math.max(0, Math.round(data.value || 0)),
        priority: data.priority ?? "Medium",
        tag: data.tag?.trim() || "WhatsApp",
        owner: data.owner?.trim() || currentUser,
      };

      const prevLeads = leadsById;
      const prevCols = columns;

      setLeadsById((prev) => ({ ...prev, [tempId]: newLead }));
      setColumns((prev) => ({
        ...prev,
        [stage]: [...prev[stage], tempId],
      }));
      setAnnouncement(
        `${newLead.title} added to ${STAGE_MAP[stage].name}`,
      );
      pushAudit({
        actor: currentUser,
        action: "Added lead",
        leadTitle: newLead.title,
        toStage: STAGE_MAP[stage].name,
      });

      if (!isLiveMode) {
        return { ok: true, id: tempId };
      }

      try {
        const res = await apiRequest<{ item?: CrmLead; data?: CrmLead }>(
          "/api/v1/leads",
          {
            method: "POST",
            body: JSON.stringify({
              title: newLead.title,
              company: newLead.company,
              value: formatCurrencyAnnual(newLead.value),
              stage: STAGE_MAP[stage].apiStage,
              priority: newLead.priority,
              tag: newLead.tag,
              owner: newLead.owner,
            }),
          },
        );
        const created = res.item ?? res.data;
        if (created?.id && created.id !== tempId) {
          setLeadsById((prev) => {
            const copy = { ...prev };
            delete copy[tempId];
            copy[created.id] = { ...newLead, id: created.id };
            return copy;
          });
          setColumns((prev) => ({
            ...prev,
            [stage]: prev[stage].map((id) => (id === tempId ? created.id : id)),
          }));
          return { ok: true, id: created.id };
        }
        return { ok: true, id: tempId };
      } catch {
        setLeadsById(prevLeads);
        setColumns(prevCols);
        setErrorToast({
          message: `Failed to add "${newLead.title}".`,
          retry: () => {
            void addLeadRef.current(stage, data);
          },
        });
        return { ok: false };
      }
    },
    [columns, currentUser, isLiveMode, leadsById, pushAudit],
  );

  React.useEffect(() => {
    commitMoveRef.current = commitMove;
    addLeadRef.current = addLead;
  }, [addLead, commitMove]);

  const updateLead = React.useCallback(
    async (leadId: string, patch: Partial<PipelineLead>) => {
      const existing = leadsById[leadId];
      if (!existing) return;
      const updated = { ...existing, ...patch };
      setLeadsById((prev) => ({ ...prev, [leadId]: updated }));
      pushAudit({
        actor: currentUser,
        action: "Updated lead details",
        leadTitle: updated.title,
      });
      if (!isLiveMode) return;
      try {
        await apiRequest(`/api/v1/leads/${leadId}`, {
          method: "PATCH",
          body: JSON.stringify({
            title: updated.title,
            company: updated.company,
            value: formatCurrencyAnnual(updated.value),
            priority: updated.priority,
            tag: updated.tag,
            owner: updated.owner,
          }),
        });
      } catch {
        setLeadsById((prev) => ({ ...prev, [leadId]: existing }));
        setErrorToast({
          message: `Failed to update "${existing.title}".`,
        });
      }
    },
    [currentUser, isLiveMode, leadsById, pushAudit],
  );

  return {
    leadsById,
    columns,
    visibleColumns,
    loading,
    isLiveMode,
    ownerFilter,
    setOwnerFilter,
    searchQuery,
    setSearchQuery,
    undoState,
    dismissUndo: () => scheduleUndoClear(null),
    undoLastMove,
    errorToast,
    dismissError: () => setErrorToast(null),
    auditLogs,
    announcement,
    moveLead,
    reorderLead,
    advanceLead,
    addLead,
    updateLead,
  };
}
