"use client";

import { ArrowLeft, PanelRight } from "lucide-react";
import {
  formatInitials,
  TEAM_ASSIGNEES,
  type Conversation,
  type ConversationStatus,
} from "@/lib/inbox-data";
import { cn } from "@/lib/utils";

export function ThreadHeader({
  conversation,
  detailsOpen,
  onToggleDetails,
  onBack,
  onChangeAssignee,
  onChangeStatus,
}: {
  conversation: Conversation;
  detailsOpen: boolean;
  onToggleDetails: () => void;
  onBack?: () => void;
  onChangeAssignee: (assignee: string | null) => void;
  onChangeStatus: (status: ConversationStatus) => void;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0B111A] px-4 py-2.5">
      <div className="flex min-w-0 items-center gap-2.5">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to conversation list"
            className="inline-flex size-8 items-center justify-center rounded-lg border border-white/[0.08] text-[#F1F5F9] hover:bg-[#182330] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399] min-[820px]:hidden"
          >
            <ArrowLeft className="size-4" />
          </button>
        )}

        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#182330] text-xs font-semibold text-[#34d399]">
          {formatInitials(conversation.contact.name)}
        </span>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-sm font-semibold text-[#F1F5F9]">
              {conversation.contact.name}
            </h2>
            <span className="hidden rounded bg-[#182330] px-1.5 py-0.5 text-[11px] font-medium text-[#34d399] sm:inline">
              {conversation.contact.stage}
            </span>
          </div>
          <p className="truncate text-xs text-[#8996A8] tabular-nums">
            {conversation.contact.phone} · {conversation.contact.leadRecord}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="thread-assignee-select">
          Assignee
        </label>
        <select
          id="thread-assignee-select"
          aria-label="Assign conversation"
          value={conversation.assignee ?? ""}
          onChange={(e) => onChangeAssignee(e.target.value || null)}
          className="h-8 rounded-[10px] border border-white/[0.08] bg-[#111923] px-2.5 text-xs text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399]"
        >
          <option value="">Unassigned</option>
          {TEAM_ASSIGNEES.map((member) => (
            <option key={member} value={member}>
              {member}
            </option>
          ))}
        </select>

        <div
          role="group"
          aria-label="Conversation status"
          className="inline-flex rounded-[10px] border border-white/[0.08] bg-[#111923] p-0.5"
        >
          {(
            [
              { key: "open", label: "Open" },
              { key: "pending", label: "Pending" },
              { key: "resolved", label: "Resolved" },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={conversation.status === item.key}
              onClick={() => onChangeStatus(item.key)}
              className={cn(
                "rounded-lg px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399]",
                conversation.status === item.key
                  ? "bg-[#34d399] text-zinc-950"
                  : "text-[#8996A8] hover:text-[#F1F5F9]",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          aria-pressed={detailsOpen}
          onClick={onToggleDetails}
          className={cn(
            "hidden h-8 items-center gap-1.5 rounded-[10px] border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399] min-[1180px]:inline-flex",
            detailsOpen
              ? "border-[#34d399]/40 bg-[#34d399]/10 text-[#34d399]"
              : "border-white/[0.08] bg-[#111923] text-[#8996A8] hover:text-[#F1F5F9]",
          )}
        >
          <PanelRight className="size-3.5" />
          Details
        </button>
      </div>
    </header>
  );
}
