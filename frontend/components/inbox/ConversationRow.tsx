"use client";

import * as React from "react";
import { formatInitials, type Conversation } from "@/lib/inbox-data";
import { cn } from "@/lib/utils";

function formatRowTime(iso?: string): string {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function statusPillLabel(status: Conversation["status"]): string {
  if (status === "pending") return "Pending";
  if (status === "resolved") return "Resolved";
  return "Open";
}

export function ConversationRow({
  conversation,
  selected,
  onSelect,
  onKeyDown,
  buttonRef,
}: {
  conversation: Conversation;
  selected: boolean;
  onSelect: () => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLButtonElement>) => void;
  buttonRef?: (el: HTMLButtonElement | null) => void;
}) {
  const lastMsg = conversation.messages[conversation.messages.length - 1];
  const preview = lastMsg
    ? lastMsg.direction === "note"
      ? `Note: ${lastMsg.body}`
      : lastMsg.body
    : "No messages yet";

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onSelect}
      onKeyDown={onKeyDown}
      aria-current={selected ? "true" : undefined}
      className={cn(
        "relative flex w-full items-start gap-2.5 border-b border-white/[0.06] px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#34d399]",
        selected
          ? "bg-[#34d399]/10"
          : "hover:bg-[#182330]/60",
      )}
    >
      {selected && (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-0 w-[3px] bg-[#34d399]"
        />
      )}

      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#182330] text-xs font-semibold text-[#34d399]">
        {formatInitials(conversation.contact.name)}
      </span>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate text-sm font-semibold text-[#F1F5F9]">
            {conversation.contact.name}
          </span>
          <span className="shrink-0 text-[11px] text-[#8996A8] tabular-nums">
            {formatRowTime(lastMsg?.timestamp)}
          </span>
        </div>

        <p className="truncate text-xs text-[#8996A8]">{preview}</p>

        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className={cn(
                "rounded px-1.5 py-0.5 text-[10px] font-medium",
                conversation.status === "resolved"
                  ? "bg-emerald-500/15 text-emerald-300"
                  : conversation.status === "pending"
                    ? "bg-amber-500/15 text-amber-300"
                    : "bg-sky-500/15 text-sky-300",
              )}
            >
              {statusPillLabel(conversation.status)}
            </span>
            <span className="truncate text-[11px] text-[#8996A8]">
              {conversation.assignee ?? "Unassigned"}
            </span>
          </div>

          {conversation.unreadCount > 0 && (
            <span
              aria-label={`${conversation.unreadCount} unread messages`}
              className="inline-flex min-w-5 items-center justify-center rounded-full bg-[#34d399] px-1.5 py-0.5 text-[10px] font-semibold text-zinc-950 tabular-nums"
            >
              {conversation.unreadCount}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
