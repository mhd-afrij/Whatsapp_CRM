"use client";

import { useEffect, useState } from "react";
import type { CrmConversation, ThreadMessage } from "@whatsapp-crm/shared";
import {
  ArrowLeft,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Clock,
  Lock,
  Mail,
  MapPin,
  Paperclip,
  Pencil,
  Phone,
  Play,
  Plus,
  Send,
  Smile,
  UserCheck,
} from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { useWhatsAppRealtime } from "@/hooks/useWhatsAppRealtime";
import { apiRequest } from "@/lib/api";
import { cn } from "@/lib/utils";

type FilterTab =
  | "All"
  | "My"
  | "Unassigned"
  | "Open"
  | "Pending"
  | "Closed";

const FILTER_TABS: FilterTab[] = [
  "All",
  "My",
  "Unassigned",
  "Open",
  "Pending",
  "Closed",
];

interface InboxConversation extends CrmConversation {
  accountId?: string;
  accountName?: string;
  remoteJid?: string;
}

interface InboxWhatsAppAccount {
  id: string;
  name: string;
  status: string;
  phoneNumber: string | null;
}

export default function SharedInboxPage() {
  const [activeFilter, setActiveFilter] = useState<FilterTab>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [accounts, setAccounts] = useState<InboxWhatsAppAccount[]>([]);
  const [accountFilter, setAccountFilter] = useState<string>("all");
  const [conversations, setConversations] = useState<InboxConversation[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [draft, setDraft] = useState("");
  const [isPrivateNoteMode, setIsPrivateNoteMode] = useState(false);
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [mobileShowThread, setMobileShowThread] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [savedReplies, setSavedReplies] = useState<
    Array<{ id: string; title: string; shortcut: string; content: string }>
  >([]);

  useEffect(() => {
    let active = true;

    async function loadInbox() {
      const waResult = await apiRequest<{
        data: InboxWhatsAppAccount[];
      }>("/api/whatsapp/accounts")
        .then(async (accRes) => {
          const accList = accRes.data || [];
          if (accList.length === 0) {
            return { accounts: [] as InboxWhatsAppAccount[], items: [] as InboxConversation[] };
          }

          const normalizePhone = (jid: string) => jid.replace(/:\d+@.*|@.*/, "");
          const allConvs: InboxConversation[] = [];

          await Promise.all(
            accList.map(async (account) => {
              const [chatsRes, msgsRes] = await Promise.all([
                apiRequest<{
                  data: Array<{
                    id: string;
                    remoteJid: string;
                    lastMessageAt: string | null;
                    unreadCount: number;
                  }>;
                }>(`/api/whatsapp/accounts/${account.id}/chats`).catch(() => ({ data: [] })),
                apiRequest<{
                  data: Array<{
                    id: string;
                    remoteJid: string;
                    direction: "inbound" | "outbound";
                    content: string | null;
                    timestamp: string;
                  }>;
                }>(`/api/whatsapp/accounts/${account.id}/messages`).catch(() => ({ data: [] })),
              ]);

              const msgsByJid = new Map<string, ThreadMessage[]>();
              for (const m of msgsRes.data || []) {
                const list = msgsByJid.get(m.remoteJid) || [];
                if (!list.some((x) => x.id === m.id)) {
                  list.push({
                    id: m.id,
                    kind: m.direction === "outbound" ? "outgoing" : "incoming",
                    text: m.content || "",
                    time: new Date(m.timestamp).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    }),
                  });
                }
                msgsByJid.set(m.remoteJid, list);
              }

              for (const chat of chatsRes.data || []) {
                const phone = normalizePhone(chat.remoteJid);
                const thread = msgsByJid.get(chat.remoteJid) || [];
                const lastMsg = thread[thread.length - 1];
                allConvs.push({
                  id: `wa:${account.id}:${chat.remoteJid}`,
                  accountId: account.id,
                  accountName: account.name,
                  remoteJid: chat.remoteJid,
                  contactId: phone,
                  name: phone,
                  initials: phone.slice(-2).toUpperCase() || "WA",
                  role: "Customer",
                  phone,
                  email: "",
                  location: "WhatsApp",
                  company: account.name,
                  lastMessage: lastMsg?.text || "No messages yet",
                  time: chat.lastMessageAt
                    ? new Date(chat.lastMessageAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : "",
                  unread: chat.unreadCount || 0,
                  status: account.status === "CONNECTED" ? "online" : "offline",
                  inboxStatus: "Open",
                  assignedTo: "Unassigned",
                  tags: ["WhatsApp", account.name],
                  dealSize: "$0",
                  probability: "0%",
                  stage: "Active",
                  messages: thread,
                });
              }
            }),
          );

          return { accounts: accList, items: allConvs };
        })
        .catch(() => ({
          accounts: [] as InboxWhatsAppAccount[],
          items: [] as InboxConversation[],
        }));

      if (!active) return;
      setAccounts(waResult.accounts);
      setConversations(waResult.items);
      if (waResult.items.length > 0) {
        setSelectedId((prev) => prev || waResult.items[0].id);
      }
      apiRequest<{
        data: Array<{ id: string; title: string; shortcut: string; content: string }>;
      }>("/api/whatsapp/saved-replies")
        .then((sr) => {
          if (active) setSavedReplies(sr.data ?? []);
        })
        .catch(() => undefined);
      setLoading(false);
    }

    void loadInbox();
    return () => {
      active = false;
    };
  }, []);

  useWhatsAppRealtime({
    onMessage: (payload) => {
      const account = accounts.find((a) => a.id === payload.accountId);
      if (!account) return;
      const phone = payload.message.remoteJid.replace(/:\d+@.*|@.*/, "");
      const convId = `wa:${payload.accountId}:${payload.message.remoteJid}`;
      const newMsg: ThreadMessage = {
        id: payload.message.id,
        kind: payload.message.direction === "outbound" ? "outgoing" : "incoming",
        text: payload.message.content || "",
        time: new Date(payload.message.timestamp).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      };
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === convId);
        if (!exists) {
          return [
            {
              id: convId,
              accountId: payload.accountId,
              accountName: account.name,
              remoteJid: payload.message.remoteJid,
              contactId: phone,
              name: phone,
              initials: phone.slice(-2).toUpperCase() || "WA",
              role: "Customer",
              phone,
              email: "",
              location: "WhatsApp",
              company: account.name,
              lastMessage: newMsg.text || "",
              time: newMsg.time,
              unread: payload.message.direction === "inbound" ? 1 : 0,
              status: "online",
              inboxStatus: "Open",
              assignedTo: "Unassigned",
              tags: ["WhatsApp", account.name],
              dealSize: "$0",
              probability: "0%",
              stage: "Active",
              messages: [newMsg],
            },
            ...prev,
          ];
        }
        return prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                messages: c.messages.some((m) => m.id === newMsg.id)
                  ? c.messages
                  : [...c.messages, newMsg],
                lastMessage: newMsg.text || c.lastMessage,
                time: newMsg.time,
                unread:
                  payload.message.direction === "inbound" && selectedId !== convId
                    ? c.unread + 1
                    : c.unread,
              }
            : c,
        );
      });
    },
    onChat: (payload) => {
      const convId = `wa:${payload.accountId}:${payload.chat.remoteJid}`;
      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId ? { ...c, unread: payload.chat.unreadCount } : c,
        ),
      );
    },
  });

  const visibleConversations = conversations.filter((conv) => {
    const matchesAccount =
      accountFilter === "all" || conv.accountId === accountFilter;
    const matchesTab =
      activeFilter === "All" ||
      (activeFilter === "My" && conv.assignedTo !== "Unassigned") ||
      (activeFilter === "Unassigned" && conv.assignedTo === "Unassigned") ||
      conv.inboxStatus === activeFilter;

    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      conv.name.toLowerCase().includes(q) ||
      conv.lastMessage.toLowerCase().includes(q) ||
      conv.tags.some((t) => t.toLowerCase().includes(q));
    return matchesAccount && matchesTab && matchesSearch;
  });

  const activeConv =
    conversations.find((c) => c.id === selectedId) ?? visibleConversations[0];

  async function handleSelectConversation(conv: InboxConversation) {
    setSelectedId(conv.id);
    setMobileShowThread(true);
    if (conv.unread > 0 && conv.accountId && conv.remoteJid) {
      setConversations((prev) =>
        prev.map((c) => (c.id === conv.id ? { ...c, unread: 0 } : c)),
      );
      await apiRequest(
        `/api/whatsapp/accounts/${conv.accountId}/chats/${encodeURIComponent(conv.remoteJid)}/read`,
        { method: "POST" },
      ).catch(() => undefined);
    }
  }

  async function handleSend() {
    if (!activeConv) return;
    const trimmed = draft.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setSendError(null);
    try {
      if (
        activeConv.accountId &&
        activeConv.remoteJid &&
        !isPrivateNoteMode
      ) {
        const res = await apiRequest<{
          data: { id: string; content: string | null; timestamp: string };
        }>(`/api/whatsapp/accounts/${activeConv.accountId}/messages`, {
          method: "POST",
          body: JSON.stringify({
            to: activeConv.remoteJid,
            text: trimmed,
            idempotencyKey: `${activeConv.id}:${crypto.randomUUID()}`,
          }),
        });
        const newMsg: ThreadMessage = {
          id: res.data.id,
          kind: "outgoing",
          text: res.data.content || trimmed,
          time: "Just now",
        };
        setConversations((prev) =>
          prev.map((c) =>
            c.id === activeConv.id
              ? {
                  ...c,
                  messages: c.messages.some((m) => m.id === newMsg.id)
                    ? c.messages
                    : [...c.messages, newMsg],
                  lastMessage: trimmed,
                  time: "Just now",
                }
              : c,
          ),
        );
        setDraft("");
        return;
      }

      const kind = isPrivateNoteMode ? "note" : "outgoing";
      const apiConvId =
        activeConv.remoteJid ? `wa:${activeConv.remoteJid}` : activeConv.id;
      const res = await apiRequest<{ item: ThreadMessage }>(
        `/api/v1/conversations/${encodeURIComponent(apiConvId)}/messages`,
        {
          method: "POST",
          body: JSON.stringify({ kind, text: trimmed }),
        },
      );

      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConv.id
            ? {
                ...c,
                messages: [...c.messages, res.item],
                lastMessage: kind === "outgoing" ? trimmed : c.lastMessage,
                time: kind === "outgoing" ? "Just now" : c.time,
              }
            : c,
        ),
      );
      setDraft("");
    } catch (err) {
      setSendError(
        err instanceof Error ? err.message : "Failed to send message",
      );
    } finally {
      setSending(false);
    }
  }

  async function handleClaim() {
    if (!activeConv) return;
    const res = await apiRequest<{ item: CrmConversation }>(
      `/api/v1/conversations/${activeConv.id}/claim`,
      {
        method: "PATCH",
        body: JSON.stringify({ agentName: "Alex Rivera" }),
      },
    );
    setConversations((prev) =>
      prev.map((c) => (c.id === activeConv.id ? res.item : c)),
    );
  }

  return (
    <AppShell
      fullBleed
      searchPlaceholder="Search conversations, tags, or contacts..."
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
    >
      <div className="flex-1 flex h-[calc(100dvh-4rem)] overflow-hidden w-full min-w-0 bg-[#090D16]">
        {/* Column 1: Inbox Navigation & Conversation List */}
        <section
          className={cn(
            "w-full md:w-80 border-e border-white/[0.06] flex flex-col bg-[#0E1525] shrink-0",
            mobileShowThread ? "hidden md:flex" : "flex",
          )}
        >
          <div className="p-3 border-b border-white/[0.06] space-y-2">
            {accounts.length > 0 && (
              <select
                aria-label="Filter by WhatsApp account"
                value={accountFilter}
                onChange={(e) => setAccountFilter(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-white/[0.08] bg-[#090D16] text-[12px] text-on-surface"
              >
                <option value="all">All WhatsApp Accounts ({accounts.length})</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.status})
                  </option>
                ))}
              </select>
            )}
            <div className="flex items-center gap-1 text-[12px] leading-4 font-medium overflow-hidden">
              {FILTER_TABS.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveFilter(tab)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg whitespace-nowrap transition-colors",
                    activeFilter === tab
                      ? "bg-primary text-on-primary"
                      : "bg-surface-container hover:bg-surface-variant text-on-surface",
                  )}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-border">
            {visibleConversations.map((conv) => {
              const isSelected = activeConv && conv.id === activeConv.id;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => void handleSelectConversation(conv)}
                  className={cn(
                    "w-full text-start p-3 cursor-pointer transition-colors",
                    isSelected
                      ? "bg-surface-container-low"
                      : "hover:bg-surface-container-low",
                  )}
                >
                  <div className="flex items-start space-x-3">
                    <div className="relative shrink-0">
                      <div className="w-10 h-10 rounded-full bg-secondary-container text-on-secondary-container font-bold text-xs flex items-center justify-center">
                        {conv.initials}
                      </div>
                      <span
                        className={cn(
                          "absolute bottom-0 end-0 w-3 h-3 border-2 border-surface rounded-full",
                          conv.status === "online" && "bg-success",
                          conv.status === "away" && "bg-warning",
                          conv.status === "offline" && "bg-surface-variant",
                        )}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-0.5">
                        <h4
                          className={cn(
                            "text-[14px] leading-5 text-on-surface truncate",
                            isSelected || conv.unread > 0
                              ? "font-semibold"
                              : "font-medium",
                          )}
                        >
                          {conv.name}
                        </h4>
                        <span className="text-[12px] leading-4 text-secondary-text">
                          {conv.time}
                        </span>
                      </div>
                      <p className="text-[13px] leading-[18px] text-on-surface-variant truncate mb-2">
                        {conv.lastMessage}
                      </p>
                      <div className="flex items-center justify-between">
                        <div className="flex flex-wrap gap-1">
                          {conv.tags.map((tag) => (
                            <span
                              key={tag}
                              className={cn(
                                "px-2 py-0.5 text-[12px] leading-4 rounded font-medium",
                                tag === "Support"
                                  ? "bg-error-container text-on-error-container"
                                  : tag === "Sales"
                                    ? "bg-surface-container-high text-on-surface-variant"
                                    : "bg-secondary-container text-on-secondary-container",
                              )}
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                        {conv.unread > 0 && (
                          <span className="w-5 h-5 bg-primary text-on-primary rounded-full flex items-center justify-center text-[12px] font-bold">
                            {conv.unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Column 2: Center Chat Thread */}
        {activeConv ? (
          <section
            className={cn(
              "flex-1 flex flex-col bg-background relative min-w-0",
              mobileShowThread ? "flex" : "hidden md:flex",
            )}
          >
            <div className="px-4 sm:px-6 py-3 bg-surface border-b border-border flex items-center justify-between gap-3">
              <div className="flex items-center space-x-3 min-w-0">
                <button
                  type="button"
                  aria-label="Back to conversations"
                  onClick={() => setMobileShowThread(false)}
                  className="md:hidden p-1.5 rounded-lg hover:bg-surface-container text-on-surface-variant shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="w-10 h-10 rounded-full bg-primary/15 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                  {activeConv.initials}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center space-x-2">
                    <h3 className="text-[16px] leading-6 font-semibold text-on-surface truncate">
                      {activeConv.name}
                    </h3>
                    <span className="px-2 py-0.5 text-[12px] leading-4 bg-success/10 text-success rounded-full font-medium">
                      {activeConv.status === "online" ? "Online" : "Active"}
                    </span>
                  </div>
                  <p className="text-[13px] leading-[18px] text-secondary-text truncate">
                    {activeConv.phone} • {activeConv.company}
                  </p>
                </div>
              </div>
              <div className="flex items-center space-x-3 shrink-0">
                <div className="hidden sm:flex items-center space-x-2 bg-surface-container-low px-3 py-1.5 rounded-lg border border-border">
                  <span className="text-[13px] text-on-surface-variant">
                    Assigned to:
                  </span>
                  <span className="text-[13px] font-semibold text-on-surface">
                    {activeConv.assignedTo}
                  </span>
                  <ChevronDown className="w-4 h-4 text-on-surface-variant" />
                </div>
                <button
                  type="button"
                  onClick={handleClaim}
                  className="bg-surface border border-border hover:bg-surface-container text-on-surface px-3 py-1.5 rounded-lg text-[14px] font-medium flex items-center space-x-1.5"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>Claim</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="flex justify-center my-2">
                <span className="px-3 py-1 bg-surface-container text-on-surface-variant text-[12px] font-medium rounded-full">
                  Today, October 18
                </span>
              </div>

              {activeConv.messages.map((msg, index) => {
                if (msg.kind === "note") {
                  return (
                    <div
                      key={msg.id}
                      className="mx-auto my-4 w-full max-w-2xl bg-[#FFFBEB] border border-[#FDE68A] p-4 rounded-xl shadow-sm"
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <div className="flex items-center space-x-2">
                          <Lock className="w-4 h-4 text-warning" />
                          <span className="text-[12px] font-bold text-warning uppercase tracking-wider">
                            Private Note
                          </span>
                        </div>
                        <span className="text-[12px] text-secondary-text">
                          {msg.author} • {msg.time}
                        </span>
                      </div>
                      <p className="text-[13px] leading-[18px] text-on-surface">
                        {msg.text}
                      </p>
                    </div>
                  );
                }

                if (msg.kind === "voice") {
                  return (
                    <div
                      key={msg.id}
                      className="flex items-end space-x-2 max-w-xl"
                    >
                      <div className="w-8 h-8 rounded-full bg-secondary-container text-on-secondary-container font-bold text-[11px] flex items-center justify-center mb-1 shrink-0">
                        {activeConv.initials}
                      </div>
                      <div className="bg-surface border border-border p-3.5 rounded-xl rounded-bl-sm shadow-sm space-y-2 w-80">
                        <div className="flex items-center space-x-3">
                          <button
                            type="button"
                            aria-label="Play voice note"
                            className="w-10 h-10 rounded-full bg-primary text-on-primary flex items-center justify-center shrink-0"
                          >
                            <Play className="w-4 h-4 fill-current" />
                          </button>
                          <div className="flex-1">
                            <div className="h-1 bg-surface-container-high rounded-full overflow-hidden">
                              <div className="w-1/3 h-full bg-primary" />
                            </div>
                            <div className="flex justify-between text-[12px] text-secondary-text mt-1">
                              <span>Voice Note</span>
                              <span>{msg.duration}</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center justify-end text-[12px] text-secondary-text">
                          <span>{msg.time}</span>
                        </div>
                      </div>
                    </div>
                  );
                }

                if (msg.kind === "outgoing") {
                  return (
                    <div key={`${msg.id}-${index}`} className="space-y-4">
                      {index === 3 && (
                        <div className="flex items-center my-4">
                          <div className="flex-1 border-t border-error/40" />
                          <span className="px-3 py-1 bg-error-container text-on-error-container text-[12px] rounded-full mx-4 font-medium">
                            New Messages
                          </span>
                          <div className="flex-1 border-t border-error/40" />
                        </div>
                      )}
                      <div className="flex items-end justify-end space-x-2 max-w-xl ms-auto">
                        <div className="bg-primary text-on-primary p-3.5 rounded-xl rounded-br-sm shadow-sm space-y-1">
                          <p className="text-[14px] leading-5">{msg.text}</p>
                          <div className="flex items-center justify-end space-x-1 text-[12px] text-primary-fixed-dim pt-1">
                            <span>{msg.time}</span>
                            <CheckCheck className="w-4 h-4" />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={msg.id}
                    className="flex items-end space-x-2 max-w-xl"
                  >
                    <div className="w-8 h-8 rounded-full bg-secondary-container text-on-secondary-container font-bold text-[11px] flex items-center justify-center mb-1 shrink-0">
                      {activeConv.initials}
                    </div>
                    <div className="bg-surface border border-border p-3.5 rounded-xl rounded-bl-sm shadow-sm space-y-1">
                      <p className="text-[14px] leading-5 text-on-surface">
                        {msg.text}
                      </p>
                      <div className="flex items-center justify-end text-[12px] text-secondary-text pt-1">
                        <span>{msg.time}</span>
                      </div>
                    </div>
                  </div>
                );
              })}

            </div>

            <div className="p-4 bg-surface border-t border-border space-y-2">
              {sendError && (
                <div className="px-3 py-1.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-[12px] flex items-center justify-between">
                  <span>{sendError}</span>
                  <button
                    type="button"
                    onClick={() => setSendError(null)}
                    className="underline text-[11px] cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}
              {savedReplies.length > 0 && !isPrivateNoteMode && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  <span className="text-[11px] text-secondary-text shrink-0">
                    Saved:
                  </span>
                  {savedReplies.map((sr) => (
                    <button
                      key={sr.id}
                      type="button"
                      onClick={() => setDraft(sr.content)}
                      className="px-2 py-0.5 rounded-md bg-surface-container hover:bg-surface-variant text-[11px] text-on-surface whitespace-nowrap cursor-pointer"
                      title={sr.content}
                    >
                      {sr.title}
                    </button>
                  ))}
                </div>
              )}
              <div
                className={cn(
                  "flex items-center space-x-2 border rounded-xl p-2 transition-colors",
                  isPrivateNoteMode
                    ? "bg-[#FFFBEB] border-[#FDE68A]"
                    : "bg-surface-container-low border-border",
                )}
              >
                <button
                  type="button"
                  className="p-2 text-on-surface-variant hover:text-on-surface rounded-lg hover:bg-surface transition-colors"
                  title="Attach file"
                >
                  <Paperclip className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  className="p-2 text-on-surface-variant hover:text-on-surface rounded-lg hover:bg-surface transition-colors"
                  title="Insert Emoji"
                >
                  <Smile className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrivateNoteMode((v) => !v)}
                  className={cn(
                    "p-2 rounded-lg transition-colors",
                    isPrivateNoteMode
                      ? "bg-warning/20 text-warning"
                      : "text-on-surface-variant hover:text-on-surface hover:bg-surface",
                  )}
                  title="Toggle Private Note Mode"
                >
                  <Lock className="w-4 h-4" />
                </button>
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleSend();
                    }
                  }}
                  placeholder={
                    isPrivateNoteMode
                      ? "Write an internal private note..."
                      : "Type a WhatsApp message or private note..."
                  }
                  className="flex-1 bg-transparent border-none focus:outline-none text-[14px] text-on-surface px-2"
                />
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => void handleSend()}
                  className={cn(
                    "p-2.5 rounded-lg flex items-center justify-center transition-all duration-200 disabled:opacity-60",
                    isPrivateNoteMode
                      ? "bg-warning text-white hover:opacity-90"
                      : "bg-primary hover:bg-primary-hover text-on-primary",
                  )}
                  title="Send Message"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          </section>
        ) : (
          <div className="flex-1 flex items-center justify-center text-secondary-text text-[14px]">
            {loading
              ? "Loading conversations..."
              : "No conversations yet. Send or receive a WhatsApp message to see it here."}
          </div>
        )}

        {/* Column 3: Right Customer Context */}
        {activeConv && (
          <section className="hidden xl:flex w-80 border-s border-border bg-surface flex-col overflow-y-auto shrink-0">
            <div className="p-6 border-b border-border text-center">
              <div className="w-20 h-20 rounded-full bg-primary/15 text-primary font-bold text-xl flex items-center justify-center mx-auto mb-3 border-2 border-primary-container">
                {activeConv.initials}
              </div>
              <h3 className="text-[20px] leading-7 font-semibold text-on-surface">
                {activeConv.name}
              </h3>
              <p className="text-[13px] leading-[18px] text-secondary-text">
                {activeConv.role}
              </p>
              <div className="flex justify-center space-x-2 mt-4">
                <button
                  type="button"
                  className="bg-primary hover:bg-primary-hover text-on-primary px-3 py-1.5 rounded-lg text-[14px] font-medium flex items-center space-x-1.5"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit Profile</span>
                </button>
              </div>
            </div>

            <div className="p-4 border-b border-border space-y-3">
              <h4 className="text-[16px] leading-6 font-semibold text-on-surface">
                Contact Information
              </h4>
              <div className="space-y-2 text-[13px] leading-[18px]">
                <div className="flex items-center space-x-3 text-on-surface-variant">
                  <Phone className="w-4 h-4 shrink-0" />
                  <span>{activeConv.phone}</span>
                </div>
                <div className="flex items-center space-x-3 text-on-surface-variant">
                  <Mail className="w-4 h-4 shrink-0" />
                  <span>{activeConv.email}</span>
                </div>
                <div className="flex items-center space-x-3 text-on-surface-variant">
                  <MapPin className="w-4 h-4 shrink-0" />
                  <span>{activeConv.location}</span>
                </div>
              </div>
            </div>

            <div className="p-4 border-b border-border space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-[16px] leading-6 font-semibold text-on-surface">
                  Tags
                </h4>
                <button
                  type="button"
                  className="text-primary hover:text-primary-hover text-[13px] font-medium flex items-center space-x-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Tag</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {activeConv.tags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2.5 py-1 bg-secondary-container text-on-secondary-container rounded-lg text-[12px] font-medium"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            <div className="p-4 border-b border-border space-y-3">
              <h4 className="text-[16px] leading-6 font-semibold text-on-surface">
                Lead Summary
              </h4>
              <div className="bg-surface-container-low p-3 rounded-lg text-[13px] text-on-surface space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-secondary-text">Deal Size:</span>
                  <span className="font-semibold text-success">
                    {activeConv.dealSize}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-secondary-text">Probability:</span>
                  <span className="font-semibold">
                    {activeConv.probability}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-secondary-text">Stage:</span>
                  <span className="font-semibold text-primary">
                    {activeConv.stage}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-[16px] leading-6 font-semibold text-on-surface">
                  Follow-up Tasks
                </h4>
                <button
                  type="button"
                  className="text-primary hover:text-primary-hover text-[13px] font-medium flex items-center space-x-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Task</span>
                </button>
              </div>
              <div className="space-y-2">
                <div className="p-3 bg-surface-container-low border border-border rounded-lg space-y-1">
                  <div className="flex items-start justify-between">
                    <span className="text-[13px] font-medium line-through text-secondary-text">
                      Send SLA contract document
                    </span>
                    <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                  </div>
                  <p className="text-[12px] text-secondary-text">
                    Completed Oct 17 by Alex Rivera
                  </p>
                </div>
                <div className="p-3 bg-surface-container-low border border-border rounded-lg space-y-1">
                  <div className="flex items-start justify-between">
                    <span className="text-[13px] font-medium text-on-surface">
                      Product walkthrough meeting
                    </span>
                    <Clock className="w-4 h-4 text-warning shrink-0" />
                  </div>
                  <p className="text-[12px] text-secondary-text">
                    Due Tomorrow, 2:00 PM
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}
