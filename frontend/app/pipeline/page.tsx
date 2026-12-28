"use client";

import * as React from "react";
import { Plus, Search } from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { PIPELINE_OWNERS, findLeadStage } from "@/lib/pipeline-data";
import { usePipelineStore } from "@/hooks/usePipelineStore";
import { SummaryStrip } from "@/components/pipeline/SummaryStrip";
import { PipelineBoard } from "@/components/pipeline/PipelineBoard";
import { UndoToast } from "@/components/pipeline/UndoToast";
import { AddLeadModal } from "@/components/pipeline/AddLeadModal";
import { LeadDetailDrawer } from "@/components/pipeline/LeadDetailDrawer";

export default function PipelinePage() {
  const {
    leadsById,
    columns,
    visibleColumns,
    ownerFilter,
    setOwnerFilter,
    searchQuery,
    setSearchQuery,
    undoState,
    dismissUndo,
    undoLastMove,
    errorToast,
    dismissError,
    auditLogs,
    announcement,
    moveLead,
    reorderLead,
    advanceLead,
    addLead,
    updateLead,
  } = usePipelineStore();

  const [modalOpen, setModalOpen] = React.useState(false);
  const [selectedLeadId, setSelectedLeadId] = React.useState<string | null>(
    null,
  );

  const selectedLead = selectedLeadId
    ? (leadsById[selectedLeadId] ?? null)
    : null;
  const selectedLeadStage = selectedLeadId
    ? findLeadStage(columns, selectedLeadId)
    : null;

  const ownerOptions = React.useMemo(() => {
    const set = new Set<string>(PIPELINE_OWNERS);
    Object.values(leadsById).forEach((l) => {
      if (l.owner) set.add(l.owner);
    });
    return Array.from(set);
  }, [leadsById]);

  return (
    <AppShell
      searchPlaceholder="Search leads or companies..."
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
    >
      <div className="flex h-full min-h-0 flex-col gap-5 bg-[#0A0F14] text-[#EAF0F6]">
        <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#1FD19A]">
              Pipeline
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-[#EAF0F6]">
              Sales pipeline
            </h1>
            <p className="mt-1 max-w-xl text-[13px] leading-5 text-[#93A1B0]">
              Drag a card to another stage, or focus a card and press Alt +
              arrow keys.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div>
              <label htmlFor="pipeline-owner-filter" className="sr-only">
                Filter by owner
              </label>
              <select
                id="pipeline-owner-filter"
                value={ownerFilter}
                onChange={(e) => setOwnerFilter(e.target.value)}
                className="h-9 rounded-[10px] border border-[#344453] bg-[#111820] px-3 text-xs text-[#EAF0F6] focus-visible:border-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
              >
                <option value="all">All owners</option>
                {ownerOptions.map((owner) => (
                  <option key={owner} value={owner}>
                    {owner}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[#93A1B0]"
                aria-hidden="true"
              />
              <label htmlFor="pipeline-search" className="sr-only">
                Search leads or companies
              </label>
              <input
                id="pipeline-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search leads or companies"
                className="h-9 w-56 rounded-[10px] border border-[#344453] bg-[#111820] pl-8 pr-3 text-xs text-[#EAF0F6] placeholder:text-[#93A1B0]/70 focus-visible:border-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
              />
            </div>

            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-[#1FD19A] px-3.5 text-xs font-semibold text-[#04241A] transition-colors hover:bg-[#19B987] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Add lead
            </button>
          </div>
        </header>

        <SummaryStrip leadsById={leadsById} columns={columns} />

        <PipelineBoard
          leadsById={leadsById}
          columns={columns}
          visibleColumns={visibleColumns}
          announcement={announcement}
          onSelectLead={(id) => setSelectedLeadId(id)}
          onMoveLead={moveLead}
          onReorderLead={reorderLead}
          onAdvanceLead={advanceLead}
          onAddLead={addLead}
        />

        <LeadDetailDrawer
          key={selectedLead?.id ?? "none"}
          lead={selectedLead}
          stageId={selectedLeadStage}
          auditLogs={auditLogs}
          onClose={() => setSelectedLeadId(null)}
          onMoveStage={(id, stage) => {
            void moveLead(id, stage, columns[stage].length);
          }}
          onUpdateLead={(id, patch) => {
            void updateLead(id, patch);
          }}
        />

        <UndoToast
          undoState={undoState}
          errorToast={errorToast}
          onUndo={() => void undoLastMove()}
          onDismissUndo={dismissUndo}
          onDismissError={dismissError}
        />

        <AddLeadModal
          open={modalOpen}
          defaultOwner={ownerOptions[0] ?? "MBM Afrij"}
          onClose={() => setModalOpen(false)}
          onSubmit={(stage, data) => {
            void addLead(stage, data);
          }}
        />
      </div>
    </AppShell>
  );
}
