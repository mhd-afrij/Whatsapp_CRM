"use client";

import * as React from "react";
import { X } from "lucide-react";
import {
  PIPELINE_OWNERS,
  STAGES,
  type LeadPriority,
  type StageId,
} from "@/lib/pipeline-data";

export function AddLeadModal({
  open,
  defaultOwner,
  onClose,
  onSubmit,
}: {
  open: boolean;
  defaultOwner: string;
  onClose: () => void;
  onSubmit: (
    stage: StageId,
    data: {
      title: string;
      company: string;
      value: number;
      priority: LeadPriority;
      tag: string;
      owner: string;
    },
  ) => void;
}) {
  const [title, setTitle] = React.useState("");
  const [company, setCompany] = React.useState("");
  const [valueDigits, setValueDigits] = React.useState("");
  const [stage, setStage] = React.useState<StageId>("new");
  const [priority, setPriority] = React.useState<LeadPriority>("Medium");
  const [tag, setTag] = React.useState("WhatsApp");
  const [owner, setOwner] = React.useState(defaultOwner);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !company.trim()) return;
    onSubmit(stage, {
      title: title.trim(),
      company: company.trim(),
      value: valueDigits ? Number.parseInt(valueDigits, 10) : 0,
      priority,
      tag: tag.trim() || "WhatsApp",
      owner,
    });
    setTitle("");
    setCompany("");
    setValueDigits("");
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add lead"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-md rounded-[12px] border border-[#222D38] bg-[#111820] p-5 text-[#EAF0F6] shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">Add lead</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-[8px] p-1 text-[#93A1B0] hover:text-[#EAF0F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label
              htmlFor="modal-lead-title"
              className="mb-1 block text-xs font-medium text-[#93A1B0]"
            >
              Lead title
            </label>
            <input
              id="modal-lead-title"
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Multi-agent WhatsApp Support"
              className="w-full rounded-[10px] border border-[#344453] bg-[#0A0F14] px-3 py-2 text-sm text-[#EAF0F6] focus-visible:border-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]/60"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="modal-lead-company"
                className="mb-1 block text-xs font-medium text-[#93A1B0]"
              >
                Company
              </label>
              <input
                id="modal-lead-company"
                type="text"
                required
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Company name"
                className="w-full rounded-[10px] border border-[#344453] bg-[#0A0F14] px-3 py-2 text-sm text-[#EAF0F6] focus-visible:border-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]/60"
              />
            </div>

            <div>
              <label
                htmlFor="modal-lead-value"
                className="mb-1 block text-xs font-medium text-[#93A1B0]"
              >
                Annual value ($)
              </label>
              <input
                id="modal-lead-value"
                type="text"
                inputMode="numeric"
                value={valueDigits}
                onChange={(e) =>
                  setValueDigits(e.target.value.replace(/\D/g, ""))
                }
                placeholder="24000"
                className="w-full rounded-[10px] border border-[#344453] bg-[#0A0F14] px-3 py-2 text-sm text-[#EAF0F6] tabular-nums focus-visible:border-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]/60"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="modal-lead-stage"
                className="mb-1 block text-xs font-medium text-[#93A1B0]"
              >
                Stage
              </label>
              <select
                id="modal-lead-stage"
                value={stage}
                onChange={(e) => setStage(e.target.value as StageId)}
                className="w-full rounded-[10px] border border-[#344453] bg-[#0A0F14] px-3 py-2 text-sm text-[#EAF0F6] focus-visible:border-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]/60"
              >
                {STAGES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="modal-lead-priority"
                className="mb-1 block text-xs font-medium text-[#93A1B0]"
              >
                Priority
              </label>
              <select
                id="modal-lead-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as LeadPriority)}
                className="w-full rounded-[10px] border border-[#344453] bg-[#0A0F14] px-3 py-2 text-sm text-[#EAF0F6] focus-visible:border-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]/60"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Normal">Normal</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="modal-lead-tag"
                className="mb-1 block text-xs font-medium text-[#93A1B0]"
              >
                Tag
              </label>
              <input
                id="modal-lead-tag"
                type="text"
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder="VIP lead"
                className="w-full rounded-[10px] border border-[#344453] bg-[#0A0F14] px-3 py-2 text-sm text-[#EAF0F6] focus-visible:border-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]/60"
              />
            </div>

            <div>
              <label
                htmlFor="modal-lead-owner"
                className="mb-1 block text-xs font-medium text-[#93A1B0]"
              >
                Owner
              </label>
              <select
                id="modal-lead-owner"
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
                className="w-full rounded-[10px] border border-[#344453] bg-[#0A0F14] px-3 py-2 text-sm text-[#EAF0F6] focus-visible:border-[#1FD19A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]/60"
              >
                {PIPELINE_OWNERS.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-[10px] border border-[#222D38] px-3.5 py-2 text-xs font-medium text-[#93A1B0] hover:text-[#EAF0F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-[10px] bg-[#1FD19A] px-3.5 py-2 text-xs font-semibold text-[#04241A] hover:bg-[#19B987] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1FD19A]"
            >
              Add lead
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
