"use client";

import * as React from "react";
import Link from "next/link";
import { Building2, MessageSquare, Pencil, User } from "lucide-react";
import {
  PIPELINE_OWNERS,
  STAGE_MAP,
  STAGES,
  formatCurrencyAnnual,
  formatCurrencyCompact,
  getInitials,
  type LeadPriority,
  type PipelineAuditEntry,
  type PipelineLead,
  type StageId,
} from "@/lib/pipeline-data";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const PRIORITY_STYLES: Record<LeadPriority, string> = {
  High: "border-[#FF8A8F]/45 bg-[#FF8A8F]/10 text-[#FF8A8F]",
  Medium: "border-[#F5A524]/45 bg-[#F5A524]/10 text-[#F5A524]",
  Normal: "border-[#344453] bg-[#16202A] text-[#93A1B0]",
};

export function LeadDetailDrawer({
  lead,
  stageId,
  auditLogs,
  onClose,
  onMoveStage,
  onUpdateLead,
}: {
  lead: PipelineLead | null;
  stageId: StageId | null;
  auditLogs: PipelineAuditEntry[];
  onClose: () => void;
  onMoveStage: (leadId: string, nextStage: StageId) => void;
  onUpdateLead: (leadId: string, patch: Partial<PipelineLead>) => void;
}) {
  const [editing, setEditing] = React.useState(false);
  const [title, setTitle] = React.useState(lead?.title ?? "");
  const [company, setCompany] = React.useState(lead?.company ?? "");
  const [valueDigits, setValueDigits] = React.useState(
    lead ? String(lead.value) : "",
  );
  const [priority, setPriority] = React.useState<LeadPriority>(
    lead?.priority ?? "Medium",
  );
  const [tag, setTag] = React.useState(lead?.tag ?? "WhatsApp");
  const [owner, setOwner] = React.useState(lead?.owner ?? "MBM Afrij");

  if (!lead || !stageId) return null;

  const stage = STAGE_MAP[stageId];
  const weightedValue = Math.round((lead.value * stage.probability) / 100);
  const leadLogs = auditLogs.filter((a) => a.leadTitle === lead.title);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !company.trim()) return;
    onUpdateLead(lead.id, {
      title: title.trim(),
      company: company.trim(),
      value: valueDigits ? Number.parseInt(valueDigits, 10) : 0,
      priority,
      tag: tag.trim() || "WhatsApp",
      owner,
    });
    setEditing(false);
  };

  return (
    <Sheet open={Boolean(lead)} onOpenChange={(v) => (!v ? onClose() : undefined)}>
      <SheetContent
        title={lead.title}
        className="left-auto right-0 w-full max-w-md overflow-y-auto border-l border-r-0 border-[#222D38] bg-[#111820] p-5 text-[#EAF0F6] dark:border-[#222D38] dark:bg-[#111820]"
      >
        <div className="pr-8">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center rounded-[8px] border px-2 py-0.5 text-[11px] font-medium",
                PRIORITY_STYLES[lead.priority],
              )}
            >
              {lead.priority}
            </span>
            <span className="rounded-[8px] border border-[#222D38] bg-[#0A0F14] px-2 py-0.5 text-[11px] text-[#93A1B0]">
              {lead.tag}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#222D38] bg-[#0A0F14] px-2 py-0.5 text-[11px] text-[#EAF0F6]">
              <span
                aria-hidden="true"
                style={{ backgroundColor: stage.dotColor }}
                className="size-2 rounded-full"
              />
              {stage.name} · {stage.probability}%
            </span>
          </div>

          <h2 className="mt-2.5 text-base font-semibold text-[#EAF0F6]">
            {lead.title}
          </h2>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#93A1B0]">
            <Building2 className="size-3.5" aria-hidden="true" />
            {lead.company}
          </p>
        </div>

        <div className="mt-4 space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-[10px] border border-[#222D38] bg-[#0A0F14] p-3">
              <p className="text-[11px] text-[#93A1B0]">Annual value</p>
              <p className="mt-1 text-base font-semibold text-[#1FD19A] tabular-nums">
                {formatCurrencyAnnual(lead.value)}
              </p>
            </div>
            <div className="rounded-[10px] border border-[#222D38] bg-[#0A0F14] p-3">
              <p className="text-[11px] text-[#93A1B0]">Weighted forecast</p>
              <p className="mt-1 text-base font-semibold text-[#EAF0F6] tabular-nums">
                {formatCurrencyCompact(weightedValue)}
              </p>
            </div>
          </div>

          {!editing ? (
            <>
              <div className="space-y-2 rounded-[10px] border border-[#222D38] bg-[#0A0F14] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#93A1B0]">Stage</span>
                  <select
                    aria-label="Lead stage"
                    value={stageId}
                    onChange={(e) =>
                      onMoveStage(lead.id, e.target.value as StageId)
                    }
                    className="h-7 rounded-[8px] border border-[#344453] bg-[#111820] px-2 text-xs text-[#EAF0F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
                  >
                    {STAGES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.probability}%)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#93A1B0]">Owner</span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#EAF0F6]">
                    <span className="flex size-5 items-center justify-center rounded-full border border-[#344453] bg-[#16202A] text-[9px]">
                      {getInitials(lead.owner)}
                    </span>
                    {lead.owner}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#344453] bg-[#0A0F14] px-3 py-1.5 font-medium text-[#EAF0F6] hover:border-[#1FD19A]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
                >
                  <Pencil className="size-3.5" aria-hidden="true" />
                  Edit lead
                </button>
                <Link
                  href="/inbox"
                  className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#222D38] bg-[#0A0F14] px-3 py-1.5 font-medium text-[#1FD19A] hover:border-[#1FD19A]/50"
                >
                  <MessageSquare className="size-3.5" aria-hidden="true" />
                  Open inbox
                </Link>
                <Link
                  href="/contacts"
                  className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#222D38] bg-[#0A0F14] px-3 py-1.5 font-medium text-[#93A1B0] hover:text-[#EAF0F6]"
                >
                  <User className="size-3.5" aria-hidden="true" />
                  Contacts
                </Link>
              </div>
            </>
          ) : (
            <form
              onSubmit={handleSave}
              className="space-y-3 rounded-[10px] border border-[#344453] bg-[#0A0F14] p-3"
            >
              <div>
                <label
                  htmlFor="drawer-lead-title"
                  className="mb-1 block text-[11px] font-medium text-[#93A1B0]"
                >
                  Lead title
                </label>
                <input
                  id="drawer-lead-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-[8px] border border-[#344453] bg-[#111820] px-2.5 py-1.5 text-xs text-[#EAF0F6]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="drawer-lead-company"
                    className="mb-1 block text-[11px] font-medium text-[#93A1B0]"
                  >
                    Company
                  </label>
                  <input
                    id="drawer-lead-company"
                    type="text"
                    required
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    className="w-full rounded-[8px] border border-[#344453] bg-[#111820] px-2.5 py-1.5 text-xs text-[#EAF0F6]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="drawer-lead-value"
                    className="mb-1 block text-[11px] font-medium text-[#93A1B0]"
                  >
                    Annual value ($)
                  </label>
                  <input
                    id="drawer-lead-value"
                    type="text"
                    inputMode="numeric"
                    value={valueDigits}
                    onChange={(e) =>
                      setValueDigits(e.target.value.replace(/\D/g, ""))
                    }
                    className="w-full rounded-[8px] border border-[#344453] bg-[#111820] px-2.5 py-1.5 text-xs text-[#EAF0F6] tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label
                    htmlFor="drawer-lead-priority"
                    className="mb-1 block text-[11px] font-medium text-[#93A1B0]"
                  >
                    Priority
                  </label>
                  <select
                    id="drawer-lead-priority"
                    value={priority}
                    onChange={(e) =>
                      setPriority(e.target.value as LeadPriority)
                    }
                    className="w-full rounded-[8px] border border-[#344453] bg-[#111820] px-2 py-1.5 text-xs text-[#EAF0F6]"
                  >
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Normal">Normal</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="drawer-lead-tag"
                    className="mb-1 block text-[11px] font-medium text-[#93A1B0]"
                  >
                    Tag
                  </label>
                  <input
                    id="drawer-lead-tag"
                    type="text"
                    value={tag}
                    onChange={(e) => setTag(e.target.value)}
                    className="w-full rounded-[8px] border border-[#344453] bg-[#111820] px-2 py-1.5 text-xs text-[#EAF0F6]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="drawer-lead-owner"
                    className="mb-1 block text-[11px] font-medium text-[#93A1B0]"
                  >
                    Owner
                  </label>
                  <select
                    id="drawer-lead-owner"
                    value={owner}
                    onChange={(e) => setOwner(e.target.value)}
                    className="w-full rounded-[8px] border border-[#344453] bg-[#111820] px-2 py-1.5 text-xs text-[#EAF0F6]"
                  >
                    {PIPELINE_OWNERS.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-[8px] border border-[#222D38] px-2.5 py-1 text-xs text-[#93A1B0] hover:text-[#EAF0F6]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-[8px] bg-[#1FD19A] px-2.5 py-1 text-xs font-semibold text-[#04241A] hover:bg-[#19B987]"
                >
                  Save lead
                </button>
              </div>
            </form>
          )}

          <div className="space-y-1.5 border-t border-[#222D38] pt-3">
            <h3 className="font-semibold text-[#EAF0F6]">Recent activity</h3>
            {leadLogs.length === 0 ? (
              <p className="text-[#93A1B0]">
                No stage changes recorded in this session yet.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {leadLogs.map((log) => (
                  <li key={log.id} className="text-[11px] text-[#93A1B0]">
                    <span className="font-medium text-[#EAF0F6]">
                      {log.actor}
                    </span>{" "}
                    · {log.action}
                    {log.fromStage && log.toStage
                      ? ` (${log.fromStage} → ${log.toStage})`
                      : log.toStage
                        ? ` (${log.toStage})`
                        : ""}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
