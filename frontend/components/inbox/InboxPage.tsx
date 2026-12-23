"use client";

import * as React from "react";
import { AppShell } from "@/components/crm/AppShell";
import { ConversationList } from "@/components/inbox/ConversationList";
import { type InboxFilterKey } from "@/components/inbox/FilterChips";
import { Thread } from "@/components/inbox/Thread";
import { ContactPanel } from "@/components/inbox/ContactPanel";
import { useInboxStore } from "@/hooks/useInboxStore";
import { cn } from "@/lib/utils";

export function InboxPage({
  useMockFallback = true,
}: {
  useMockFallback?: boolean;
}) {
  const store = useInboxStore({ useMockFallback });
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [filter, setFilter] = React.useState<InboxFilterKey>(() => {
    if (typeof window === "undefined") return "all";
    const filterParam = new URLSearchParams(window.location.search).get(
      "filter",
    );
    return filterParam === "unassigned" || filterParam === "mine"
      ? filterParam
      : "all";
  });
  const [search, setSearch] = React.useState("");
  const [detailsOpen, setDetailsOpen] = React.useState(true);
  const [showNewChat, setShowNewChat] = React.useState(() => {
    if (typeof window === "undefined") return false;
    return new URLSearchParams(window.location.search).get("newChat") === "1";
  });
  const [mobileShowThread, setMobileShowThread] = React.useState(false);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const openListener = () => setShowNewChat(true);
    window.addEventListener("crm:open-new-chat", openListener);
    return () => window.removeEventListener("crm:open-new-chat", openListener);
  }, []);

  const accountScoped = React.useMemo(() => {
    if (store.selectedAccountId === "all") return store.conversations;
    return store.conversations.filter(
      (c) => c.accountId === store.selectedAccountId,
    );
  }, [store.conversations, store.selectedAccountId]);

  const filterOptions = React.useMemo(
    () => [
      { key: "all" as const, label: "All", count: accountScoped.length },
      {
        key: "mine" as const,
        label: "Mine",
        count: accountScoped.filter((c) => c.assignee === store.currentUser)
          .length,
      },
      {
        key: "unassigned" as const,
        label: "Unassigned",
        count: accountScoped.filter((c) => !c.assignee).length,
      },
      {
        key: "open" as const,
        label: "Open",
        count: accountScoped.filter((c) => c.status === "open").length,
      },
      {
        key: "pending" as const,
        label: "Pending",
        count: accountScoped.filter((c) => c.status === "pending").length,
      },
      {
        key: "resolved" as const,
        label: "Resolved",
        count: accountScoped.filter((c) => c.status === "resolved").length,
      },
    ],
    [accountScoped, store.currentUser],
  );

  const visibleConversations = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return accountScoped.filter((c) => {
      if (filter === "mine" && c.assignee !== store.currentUser) return false;
      if (filter === "unassigned" && c.assignee) return false;
      if (filter === "open" && c.status !== "open") return false;
      if (filter === "pending" && c.status !== "pending") return false;
      if (filter === "resolved" && c.status !== "resolved") return false;
      if (!q) return true;
      const msgMatch = c.messages.some((m) =>
        m.body.toLowerCase().includes(q),
      );
      return (
        c.contact.name.toLowerCase().includes(q) ||
        c.contact.phone.toLowerCase().includes(q) ||
        msgMatch
      );
    });
  }, [accountScoped, filter, search, store.currentUser]);

  const activeId =
    selectedId && visibleConversations.some((c) => c.id === selectedId)
      ? selectedId
      : (visibleConversations[0]?.id ?? null);

  const activeConversation =
    visibleConversations.find((c) => c.id === activeId) ?? null;

  const handleSelectConversation = (id: string) => {
    setSelectedId(id);
    setMobileShowThread(true);
    store.markRead(id);
  };

  return (
    <AppShell fullBleed searchPlaceholder="Search conversations, contacts, or tickets...">
      <div className="flex h-full min-h-0 w-full overflow-hidden bg-[#080C12]">
        <div
          className={cn(
            "h-full w-full shrink-0 min-[820px]:block min-[820px]:w-[340px]",
            mobileShowThread ? "hidden" : "block",
          )}
        >
          <ConversationList
            conversations={visibleConversations}
            allCount={accountScoped.length}
            selectedId={activeId}
            onSelect={handleSelectConversation}
            filter={filter}
            onFilterChange={setFilter}
            filterOptions={filterOptions}
            search={search}
            onSearchChange={setSearch}
            showNewChat={showNewChat}
            onToggleNewChat={setShowNewChat}
            onCreateNewChat={async (input) => {
              const res = await store.startNewChat(input);
              if (res.ok && res.conversationId) {
                setSelectedId(res.conversationId);
                setMobileShowThread(true);
              }
              return res;
            }}
            accounts={store.accounts}
            selectedAccountId={store.selectedAccountId}
            onAccountChange={store.setSelectedAccountId}
          />
        </div>

        <div
          className={cn(
            "h-full min-w-0 flex-1 min-[820px]:flex",
            mobileShowThread ? "flex" : "hidden",
          )}
        >
          <Thread
            conversation={activeConversation}
            detailsOpen={detailsOpen}
            onToggleDetails={() => setDetailsOpen((o) => !o)}
            onBack={() => setMobileShowThread(false)}
            onChangeAssignee={(assignee) => {
              if (activeConversation) {
                void store.changeAssignee(activeConversation.id, assignee);
              }
            }}
            onChangeStatus={(status) => {
              if (activeConversation) {
                void store.changeStatus(activeConversation.id, status);
              }
            }}
            onDraftChange={(val) => {
              if (activeConversation) {
                store.setDraft(activeConversation.id, val);
              }
            }}
            onSendMessage={(body, attachment) => {
              if (!activeConversation) {
                return Promise.resolve({
                  ok: false,
                  error: "No conversation selected.",
                });
              }
              return store.sendMessage(activeConversation.id, body, attachment);
            }}
            onSendTemplate={(tpl) => {
              if (!activeConversation) {
                return Promise.resolve({
                  ok: false,
                  error: "No conversation selected.",
                });
              }
              return store.sendTemplate(activeConversation.id, tpl);
            }}
            onAddNote={(body) => {
              if (!activeConversation) {
                return Promise.resolve({
                  ok: false,
                  error: "No conversation selected.",
                });
              }
              return store.addNote(activeConversation.id, body);
            }}
          />

          {detailsOpen && activeConversation && (
            <ContactPanel
              conversation={activeConversation}
              teamAssignees={store.teamAssignees}
              onEditContact={(patch) =>
                store.editContact(activeConversation.id, patch)
              }
              onCreateLead={() =>
                store.createLeadForConversation(activeConversation.id)
              }
              onChangeAssignee={(assignee) =>
                void store.changeAssignee(activeConversation.id, assignee)
              }
              onChangeTeam={(team) =>
                store.changeTeam(activeConversation.id, team)
              }
              onAddNote={(body) => store.addNote(activeConversation.id, body)}
              onUpsertCustomField={(key, value) =>
                store.upsertCustomField(activeConversation.id, key, value)
              }
              onRemoveCustomField={(key) =>
                store.removeCustomField(activeConversation.id, key)
              }
              onAddFollowUp={(text, due) =>
                store.addFollowUp(activeConversation.id, text, due)
              }
              onToggleFollowUp={(fuId) =>
                store.toggleFollowUp(activeConversation.id, fuId)
              }
              onRemoveFollowUp={(fuId) =>
                store.removeFollowUp(activeConversation.id, fuId)
              }
              onAddTask={(title, due) =>
                store.addTask(activeConversation.id, title, due)
              }
              onToggleTask={(taskId) =>
                store.toggleTask(activeConversation.id, taskId)
              }
              onRemoveTask={(taskId) =>
                store.removeTask(activeConversation.id, taskId)
              }
            />
          )}
        </div>
      </div>
    </AppShell>
  );
}
