"use client";

import * as React from "react";
import { Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  FilterChips,
  type FilterChipOption,
  type InboxFilterKey,
} from "@/components/inbox/FilterChips";
import { NewChatForm } from "@/components/inbox/NewChatForm";
import { ConversationRow } from "@/components/inbox/ConversationRow";
import type { Conversation } from "@/lib/inbox-data";
import type { WhatsAppAccountSummary } from "@/hooks/useInboxStore";

export function ConversationList({
  conversations,
  allCount,
  selectedId,
  onSelect,
  filter,
  onFilterChange,
  filterOptions,
  search,
  onSearchChange,
  showNewChat,
  onToggleNewChat,
  onCreateNewChat,
  accounts,
  selectedAccountId,
  onAccountChange,
}: {
  conversations: Conversation[];
  allCount: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
  filter: InboxFilterKey;
  onFilterChange: (key: InboxFilterKey) => void;
  filterOptions: FilterChipOption[];
  search: string;
  onSearchChange: (value: string) => void;
  showNewChat: boolean;
  onToggleNewChat: (open: boolean) => void;
  onCreateNewChat: (input: {
    name: string;
    phone: string;
    templateId: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  accounts: WhatsAppAccountSummary[];
  selectedAccountId: string;
  onAccountChange: (accountId: string) => void;
}) {
  const searchRef = React.useRef<HTMLInputElement>(null);
  const rowRefs = React.useRef<(HTMLButtonElement | null)[]>([]);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (
        e.key === "/" &&
        tag !== "INPUT" &&
        tag !== "TEXTAREA" &&
        tag !== "SELECT"
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Escape" && showNewChat) {
        onToggleNewChat(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onToggleNewChat, showNewChat]);

  const handleRowKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = Math.min(conversations.length - 1, idx + 1);
      rowRefs.current[next]?.focus();
      const target = conversations[next];
      if (target) onSelect(target.id);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = Math.max(0, idx - 1);
      rowRefs.current[prev]?.focus();
      const target = conversations[prev];
      if (target) onSelect(target.id);
    }
  };

  return (
    <section
      aria-label="Conversation list"
      className="flex h-full flex-col border-r border-white/[0.08] bg-[#0B111A]"
    >
      <div className="space-y-2.5 border-b border-white/[0.08] p-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-base font-semibold tracking-tight text-[#F1F5F9]">
            Shared inbox
          </h1>
          <Button
            type="button"
            size="sm"
            onClick={() => onToggleNewChat(!showNewChat)}
            className="h-7 bg-[#34d399] px-2.5 text-xs font-semibold text-zinc-950 hover:bg-[#10b981]"
          >
            <Plus className="size-3.5" />
            New chat
          </Button>
        </div>

        {accounts.length > 1 && (
          <select
            aria-label="Filter by WhatsApp account"
            value={selectedAccountId}
            onChange={(e) => onAccountChange(e.target.value)}
            className="h-8 w-full rounded-[10px] border border-white/[0.08] bg-[#111923] px-2.5 text-xs text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399]"
          >
            <option value="all">All accounts ({accounts.length})</option>
            {accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name} {acc.phoneNumber ? `(${acc.phoneNumber})` : ""}
              </option>
            ))}
          </select>
        )}

        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-[#8996A8]" />
          <Input
            ref={searchRef}
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Search name, number, or message"
            placeholder="Search name, number, or message"
            className="h-8 border-white/[0.08] bg-[#111923] pr-7 pl-8 text-xs text-[#F1F5F9] placeholder:text-[#8996A8] focus-visible:ring-[#34d399]"
          />
          <kbd className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded border border-white/[0.08] bg-[#0B111A] px-1 text-[10px] text-[#8996A8]">
            /
          </kbd>
        </div>

        <FilterChips
          options={filterOptions}
          active={filter}
          onChange={onFilterChange}
        />
      </div>

      {showNewChat && (
        <NewChatForm
          onSubmit={onCreateNewChat}
          onClose={() => onToggleNewChat(false)}
        />
      )}

      <div className="flex-1 overflow-y-auto">
        {allCount === 0 ? (
          <div className="p-6 text-center text-xs leading-relaxed text-[#8996A8]">
            No conversations yet. Start a new chat or connect a WhatsApp
            account.
          </div>
        ) : conversations.length === 0 ? (
          <div className="p-6 text-center text-xs leading-relaxed text-[#8996A8]">
            No conversations match this view.
          </div>
        ) : (
          conversations.map((conv, idx) => (
            <ConversationRow
              key={conv.id}
              conversation={conv}
              selected={conv.id === selectedId}
              onSelect={() => onSelect(conv.id)}
              onKeyDown={(e) => handleRowKeyDown(e, idx)}
              buttonRef={(el) => {
                rowRefs.current[idx] = el;
              }}
            />
          ))
        )}
      </div>
    </section>
  );
}
