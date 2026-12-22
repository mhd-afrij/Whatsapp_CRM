"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import QRCode from "qrcode";
import { Loader2, Plus, RefreshCw, X } from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { apiRequest } from "@/lib/api";
import {
  useWhatsAppRealtime,
  type RealtimeChat,
  type RealtimeMessage,
} from "@/hooks/useWhatsAppRealtime";

interface WhatsAppAccount {
  id: string;
  name: string;
  phoneNumber: string | null;
  status: string;
  isDefault: boolean;
  lastConnectedAt: string | null;
}

interface WhatsAppMessage extends RealtimeMessage {
  contactId?: string | null;
}

type WhatsAppChat = RealtimeChat;

interface AccountDetails {
  stats: {
    totalMessages: number;
    inboundCount: number;
    outboundCount: number;
    activeChats: number;
  };
  recentEvents: Array<{
    id: string;
    eventType: string;
    createdAt: string;
  }>;
}

type AccountAction = "connect" | "disconnect" | "reconnect" | "unlink";
type LinkMethod = "qr" | "phone";

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function upsertMessage(
  list: WhatsAppMessage[],
  message: WhatsAppMessage,
): WhatsAppMessage[] {
  const index = list.findIndex(
    (item) => item.id === message.id || item.messageId === message.messageId,
  );
  if (index === -1) return [...list, message];
  const next = [...list];
  next[index] = message;
  return next;
}

function upsertChat(list: WhatsAppChat[], chat: WhatsAppChat): WhatsAppChat[] {
  const index = list.findIndex((item) => item.id === chat.id);
  const next = index === -1 ? [...list, chat] : [...list];
  if (index !== -1) next[index] = chat;
  return next.sort((a, b) =>
    (b.lastMessageAt ?? "").localeCompare(a.lastMessageAt ?? ""),
  );
}

function jidLabel(jid: string): string {
  return jid.split("@")[0] ?? jid;
}

function formatTime(timestamp: string): string {
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime())
    ? timestamp
    : date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatLastConnected(lastConnectedAt: string | null): string {
  if (!lastConnectedAt) return "never connected";
  const date = new Date(lastConnectedAt);
  return Number.isNaN(date.getTime())
    ? lastConnectedAt
    : `last connected ${date.toLocaleString()}`;
}

export default function WhatsAppAccountsPage() {
  const [accounts, setAccounts] = useState<WhatsAppAccount[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [linkMethod, setLinkMethod] = useState<LinkMethod>("qr");

  const [qrCode, setQrCode] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrExpiresAt, setQrExpiresAt] = useState<string | null>(null);
  const [pairingPhone, setPairingPhone] = useState("");
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [pairingLoading, setPairingLoading] = useState(false);
  const [now, setNow] = useState(0);

  useEffect(() => {
    queueMicrotask(() => setNow(Date.now()));
  }, []);

  const [newName, setNewName] = useState("");
  const [phone, setPhone] = useState("");
  const [messageText, setMessageText] = useState("");
  const [messages, setMessages] = useState<WhatsAppMessage[]>([]);
  const [chats, setChats] = useState<WhatsAppChat[]>([]);
  const [activeChat, setActiveChat] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [details, setDetails] = useState<AccountDetails | null>(null);

  const selectedIdRef = useRef<string | null>(null);
  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  const loadAccounts = useCallback(async () => {
    try {
      const response = await apiRequest<{ data: WhatsAppAccount[] }>(
        "/api/whatsapp/accounts",
      );
      const list = response.data ?? [];
      setAccounts(list);
      setSelectedId((previous) =>
        previous && list.some((account) => account.id === previous)
          ? previous
          : (list[0]?.id ?? null),
      );
    } catch (err) {
      setError(errorMessage(err, "Failed to load WhatsApp accounts"));
    }
  }, []);

  const loadQrState = useCallback(async (accountId: string) => {
    try {
      const response = await apiRequest<{
        data: { qr: string | null; expiresAt: string | null; status: string };
      }>(`/api/whatsapp/accounts/${accountId}/qr`);
      if (selectedIdRef.current !== accountId) return;
      setQrCode(response.data.qr);
      setQrExpiresAt(response.data.expiresAt);
    } catch {
      if (selectedIdRef.current !== accountId) return;
      setQrCode(null);
      setQrExpiresAt(null);
    }
  }, []);

  const loadConversation = useCallback(async (accountId: string) => {
    try {
      const [messageResponse, chatResponse, detailsResponse] = await Promise.all([
        apiRequest<{ data: WhatsAppMessage[] }>(
          `/api/whatsapp/accounts/${accountId}/messages`,
        ),
        apiRequest<{ data: WhatsAppChat[] }>(
          `/api/whatsapp/accounts/${accountId}/chats`,
        ),
        apiRequest<{ data: AccountDetails }>(
          `/api/whatsapp/accounts/${accountId}/details`,
        ).catch(() => ({ data: null })),
      ]);
      setMessages(messageResponse.data ?? []);
      setChats(chatResponse.data ?? []);
      setDetails(detailsResponse.data);
    } catch {
      // Keep last known data; polling fallback retries.
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => void loadAccounts());
  }, [loadAccounts]);

  useEffect(() => {
    if (!selectedId) {
      queueMicrotask(() => {
        setQrCode(null);
        setQrExpiresAt(null);
        setPairingCode(null);
        setMessages([]);
        setChats([]);
        setDetails(null);
        setActiveChat(null);
      });
      return;
    }

    queueMicrotask(() => {
      setActiveChat(null);
      setQrCode(null);
      setQrExpiresAt(null);
      setPairingCode(null);
    });
    queueMicrotask(() => {
      void loadQrState(selectedId);
      void loadConversation(selectedId);
    });
  }, [selectedId, loadConversation, loadQrState]);

  const realtimeConnected = useWhatsAppRealtime({
    onStatus: (payload) => {
      setAccounts((previous) =>
        previous.map((account) =>
          account.id === payload.accountId
            ? {
                ...account,
                status: payload.status,
                phoneNumber:
                  payload.phoneNumber !== undefined
                    ? payload.phoneNumber
                    : account.phoneNumber,
              }
            : account,
        ),
      );
      if (
        payload.status === "CONNECTED" &&
        payload.accountId === selectedIdRef.current
      ) {
        setQrCode(null);
        setQrExpiresAt(null);
        setPairingCode(null);
        void loadConversation(payload.accountId);
      }
    },
    onQr: (payload) => {
      if (payload.accountId !== selectedIdRef.current) return;
      setQrCode(payload.qr);
      setQrExpiresAt(payload.expiresAt);
    },
    onError: (payload) => setError(payload.error),
    onMessage: (payload) => {
      if (payload.accountId !== selectedIdRef.current) return;
      setMessages((previous) => upsertMessage(previous, payload.message));
    },
    onMessageUpdated: (payload) => {
      if (payload.accountId !== selectedIdRef.current) return;
      setMessages((previous) => upsertMessage(previous, payload.message));
    },
    onChat: (payload) => {
      if (payload.accountId !== selectedIdRef.current) return;
      setChats((previous) => upsertChat(previous, payload.chat));
    },
    onAccountDeleted: (payload) => {
      setAccounts((previous) =>
        previous.filter((account) => account.id !== payload.accountId),
      );
      if (selectedIdRef.current === payload.accountId) setSelectedId(null);
    },
    onAccountsChanged: () => {
      void loadAccounts();
    },
  });

  useEffect(() => {
    if (realtimeConnected) return;
    const timer = setInterval(() => {
      void loadAccounts();
      if (selectedIdRef.current) {
        void loadConversation(selectedIdRef.current);
        void loadQrState(selectedIdRef.current);
      }
    }, 15000);
    return () => clearInterval(timer);
  }, [realtimeConnected, loadAccounts, loadConversation, loadQrState]);

  useEffect(() => {
    if (!qrExpiresAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [qrExpiresAt]);

  useEffect(() => {
    if (!qrCode) {
      queueMicrotask(() => setQrDataUrl(null));
      return;
    }
    QRCode.toDataURL(qrCode, { width: 200, margin: 2 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(null));
  }, [qrCode]);

  const qrSecondsLeft = qrExpiresAt
    ? Math.max(0, Math.ceil((Date.parse(qrExpiresAt) - now) / 1000))
    : null;
  const qrExpired = qrExpiresAt !== null && qrSecondsLeft === 0;

  const handleAddAccount = async (event: FormEvent) => {
    event.preventDefault();
    if (!newName.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const response = await apiRequest<{ data: WhatsAppAccount }>(
        "/api/whatsapp/accounts",
        {
          method: "POST",
          body: JSON.stringify({
            name: newName.trim(),
            isDefault: accounts.length === 0,
          }),
        },
      );
      setNewName("");
      setShowAddForm(false);
      setSelectedId(response.data.id);
      setToast(`Added account "${response.data.name}".`);
      await loadAccounts();
    } catch (err) {
      setError(errorMessage(err, "Failed to create account"));
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async (
    accountId: string,
    action: AccountAction,
  ) => {
    if (
      action === "unlink" &&
      !window.confirm(
        "Unlink this device? You will need to scan a new QR code or enter a pairing code.",
      )
    ) {
      return;
    }
    setError(null);
    setBusyId(accountId);
    try {
      await apiRequest(`/api/whatsapp/accounts/${accountId}/${action}`, {
        method: "POST",
      });
      await loadAccounts();
      if (action === "unlink" || action === "disconnect") {
        setQrCode(null);
        setQrExpiresAt(null);
        setPairingCode(null);
      }
      setToast(`Account ${action} requested.`);
    } catch (err) {
      setError(errorMessage(err, `Failed to ${action} account`));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (accountId: string) => {
    if (!window.confirm("Delete this WhatsApp account and its saved session?")) {
      return;
    }
    setError(null);
    setBusyId(accountId);
    try {
      await apiRequest(`/api/whatsapp/accounts/${accountId}`, {
        method: "DELETE",
      });
      if (selectedId === accountId) setSelectedId(null);
      setToast("Account deleted.");
      await loadAccounts();
    } catch (err) {
      setError(errorMessage(err, "Failed to delete account"));
    } finally {
      setBusyId(null);
    }
  };

  const handleGetPairingCode = async (accountId: string) => {
    if (!pairingPhone.trim()) return;
    setPairingLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ data: { pairingCode: string } }>(
        `/api/whatsapp/accounts/${accountId}/pairing-code`,
        {
          method: "POST",
          body: JSON.stringify({ phoneNumber: pairingPhone.trim() }),
        },
      );
      setPairingCode(res.data.pairingCode);
      setToast("Pairing code generated.");
    } catch (err) {
      setError(errorMessage(err, "Failed to get pairing code"));
    } finally {
      setPairingLoading(false);
    }
  };

  const handleSend = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedId || !phone.trim() || !messageText.trim()) return;
    setError(null);
    setSending(true);
    try {
      const response = await apiRequest<{ data: WhatsAppMessage }>(
        `/api/whatsapp/accounts/${selectedId}/messages`,
        {
          method: "POST",
          body: JSON.stringify({
            to: phone.trim(),
            text: messageText.trim(),
          }),
        },
      );
      setMessages((previous) => upsertMessage(previous, response.data));
      setMessageText("");
      setToast("Message sent.");
    } catch (err) {
      setError(errorMessage(err, "Failed to send message"));
    } finally {
      setSending(false);
    }
  };

  const selected = accounts.find((account) => account.id === selectedId) ?? null;
  const connectedCount = accounts.filter((a) => a.status === "CONNECTED").length;
  const needsAttentionCount = accounts.length - connectedCount;
  const visibleMessages = activeChat
    ? messages.filter((message) => message.remoteJid === activeChat)
    : messages;

  return (
    <AppShell>
      <div className="space-y-5 max-w-6xl mx-auto">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-[26px] leading-8 font-bold text-[#F1F5F9] tracking-tight">
              WhatsApp accounts
            </h1>
            <p className="text-[13px] text-[#8996A8] mt-1 flex items-center gap-2">
              <span>Link and manage your business numbers.</span>
              <span
                className={`inline-flex items-center gap-1.5 font-medium ${
                  realtimeConnected ? "text-[#10B981]" : "text-[#8996A8]"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    realtimeConnected ? "bg-[#10B981]" : "bg-[#8996A8]"
                  }`}
                />
                {realtimeConnected ? "Live updates on" : "Polling fallback"}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#10B981] hover:bg-[#0ea572] text-[#052E22] text-[13px] font-semibold cursor-pointer transition shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add account
          </button>
        </div>

        {/* Inline Add Account Bar */}
        {showAddForm && (
          <form
            onSubmit={handleAddAccount}
            className="bg-[#0E141F] border border-white/[0.08] rounded-xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
          >
            <input
              type="text"
              required
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="Account name (e.g. Test, Sales Line)"
              className="flex-1 px-3.5 py-2 rounded-lg bg-[#090D16] border border-white/[0.08] text-[13px] text-[#F1F5F9] placeholder:text-[#64748B] focus:outline-none focus:border-[#10B981]"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 rounded-lg bg-[#10B981] text-[#052E22] text-[13px] font-semibold cursor-pointer disabled:opacity-60"
              >
                {loading ? "Creating..." : "Create account"}
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="p-2 rounded-lg border border-white/[0.08] text-[#8996A8] hover:text-[#F1F5F9] cursor-pointer"
                aria-label="Cancel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {/* Unified 4-Cell Stats Bar */}
        <div className="bg-[#0E141F] border border-white/[0.08] rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08]">
          <div className="px-5 py-4">
            <p className="text-[12px] text-[#8996A8]">Accounts</p>
            <p className="text-[22px] font-bold text-[#F1F5F9] mt-1">
              {accounts.length}
            </p>
          </div>
          <div className="px-5 py-4">
            <p className="text-[12px] text-[#8996A8]">Connected</p>
            <p className="text-[22px] font-bold text-[#F1F5F9] mt-1">
              {connectedCount}
            </p>
          </div>
          <div className="px-5 py-4">
            <p className="text-[12px] text-[#8996A8]">Needs attention</p>
            <p
              className={`text-[22px] font-bold mt-1 ${
                needsAttentionCount > 0 ? "text-[#F59E0B]" : "text-[#F1F5F9]"
              }`}
            >
              {needsAttentionCount}
            </p>
          </div>
          <div className="px-5 py-4">
            <p className="text-[12px] text-[#8996A8]">Chats / messages</p>
            <p className="text-[22px] font-bold text-[#F1F5F9] mt-1">
              {details?.stats.activeChats ?? chats.length} /{" "}
              {details?.stats.totalMessages ?? messages.length}
            </p>
          </div>
        </div>

        {/* Toast & Error Banners */}
        {toast && (
          <div className="px-4 py-2.5 rounded-xl bg-[#10B981]/10 border border-[#10B981]/30 text-[#10B981] text-[13px] flex items-center justify-between gap-3">
            <span>{toast}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-[12px] underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {error && (
          <div className="px-4 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-[13px] flex items-center justify-between gap-3">
            <span>{error}</span>
            {/auth|token|sign in/i.test(error) && (
              <a
                href="/login"
                className="px-3 py-1 rounded-lg bg-[#10B981] text-[#052E22] font-semibold text-[12px] shrink-0"
              >
                Sign In Now
              </a>
            )}
          </div>
        )}

        {/* Main Content */}
        {!selected ? (
          <div className="bg-[#0E141F] border border-white/[0.08] rounded-xl p-8 text-center space-y-3">
            <p className="text-[14px] text-[#F1F5F9] font-medium">
              No WhatsApp accounts yet
            </p>
            <p className="text-[13px] text-[#8996A8]">
              Click &ldquo;+ Add account&rdquo; above to link your first business
              number.
            </p>
          </div>
        ) : selected.status === "CONNECTED" ? (
          /* CONNECTED VIEW (matches Screenshot 3) */
          <div className="space-y-5">
            <div className="bg-[#0E141F] border border-white/[0.08] rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-[16px] font-bold text-[#F1F5F9]">
                  {selected.name}
                </h2>
                <p className="text-[13px] text-[#10B981] mt-0.5 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                  <span>
                    Connected ·{" "}
                    {selected.phoneNumber
                      ? `+${selected.phoneNumber}`
                      : "Linked device"}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {accounts.length > 1 && (
                  <select
                    aria-label="Switch WhatsApp account"
                    value={selected.id}
                    onChange={(e) => setSelectedId(e.target.value)}
                    className="px-3 py-1.5 rounded-lg bg-[#090D16] border border-white/[0.08] text-[12px] text-[#F1F5F9]"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.status})
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  disabled={busyId === selected.id}
                  onClick={() => void handleAction(selected.id, "reconnect")}
                  className="px-3.5 py-1.5 rounded-lg border border-white/[0.12] bg-white/[0.02] hover:bg-white/[0.06] text-[12px] font-medium text-[#F1F5F9] cursor-pointer disabled:opacity-50"
                >
                  Reconnect
                </button>
                <button
                  type="button"
                  disabled={busyId === selected.id}
                  onClick={() => void handleAction(selected.id, "disconnect")}
                  className="px-3.5 py-1.5 rounded-lg border border-white/[0.12] bg-white/[0.02] hover:bg-white/[0.06] text-[12px] font-medium text-[#F1F5F9] cursor-pointer disabled:opacity-50"
                >
                  Disconnect
                </button>
                <button
                  type="button"
                  disabled={busyId === selected.id}
                  onClick={() => void handleAction(selected.id, "unlink")}
                  className="px-3.5 py-1.5 rounded-lg border border-red-500/35 bg-red-500/[0.04] hover:bg-red-500/10 text-[12px] font-medium text-red-400 cursor-pointer disabled:opacity-50"
                >
                  Unlink device
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Chats Panel */}
              <div className="lg:col-span-4 bg-[#0E141F] border border-white/[0.08] rounded-xl p-5 flex flex-col min-h-[380px]">
                <h3 className="text-[14px] font-semibold text-[#F1F5F9] mb-3">
                  Chats
                </h3>
                {chats.length === 0 ? (
                  <p className="text-[13px] text-[#8996A8]">
                    No chats yet. New conversations will appear here.
                  </p>
                ) : (
                  <div className="space-y-1.5 overflow-y-auto">
                    {chats.map((chat) => {
                      const label = jidLabel(chat.remoteJid);
                      const isActive = activeChat === chat.remoteJid;
                      return (
                        <button
                          key={chat.id}
                          type="button"
                          onClick={() => {
                            setActiveChat(chat.remoteJid);
                            setPhone(label);
                          }}
                          className={`w-full text-left px-3 py-2.5 rounded-lg text-[13px] flex items-center justify-between transition cursor-pointer ${
                            isActive
                              ? "bg-[#10B981]/15 text-[#F1F5F9] border border-[#10B981]/40"
                              : "hover:bg-white/[0.04] text-[#CBD5E1]"
                          }`}
                        >
                          <span className="truncate font-medium">+{label}</span>
                          {chat.unreadCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#10B981] text-[#052E22] text-[11px] font-bold">
                              {chat.unreadCount}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Send a message Panel */}
              <div className="lg:col-span-8 bg-[#0E141F] border border-white/[0.08] rounded-xl p-5 space-y-4">
                <h3 className="text-[14px] font-semibold text-[#F1F5F9]">
                  Send a message
                </h3>

                <div className="min-h-[170px] max-h-[260px] overflow-y-auto border border-dashed border-white/[0.1] rounded-xl p-4 flex flex-col gap-2 bg-[#090D16]/60">
                  {visibleMessages.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center text-[13px] text-[#8996A8]">
                      No messages yet. Send one to check the connection.
                    </div>
                  ) : (
                    visibleMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`max-w-[80%] px-3 py-2 rounded-lg text-[13px] ${
                          msg.direction === "outbound"
                            ? "self-end bg-[#10B981]/20 text-[#F1F5F9]"
                            : "self-start bg-white/[0.06] text-[#E2E8F0]"
                        }`}
                      >
                        <p>{msg.content ?? `[${msg.messageType}]`}</p>
                        <p className="text-[10px] text-[#8996A8] mt-1">
                          {formatTime(msg.timestamp)} · {msg.status}
                        </p>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleSend} className="space-y-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="recipient-number"
                      className="block text-[12px] font-medium text-[#CBD5E1]"
                    >
                      Recipient number
                    </label>
                    <input
                      id="recipient-number"
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="94771234567"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#090D16] border border-white/[0.1] text-[13px] text-[#F1F5F9] placeholder:text-[#64748B] focus:outline-none focus:border-[#10B981]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="message-body"
                      className="block text-[12px] font-medium text-[#CBD5E1]"
                    >
                      Message
                    </label>
                    <textarea
                      id="message-body"
                      rows={3}
                      value={messageText}
                      onChange={(e) => setMessageText(e.target.value)}
                      placeholder="Type your message"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#090D16] border border-white/[0.1] text-[13px] text-[#F1F5F9] placeholder:text-[#64748B] focus:outline-none focus:border-[#10B981]"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[12px] text-[#8996A8]">
                      {messageText.length} characters
                    </span>
                    <button
                      type="submit"
                      disabled={sending || !phone.trim() || !messageText.trim()}
                      className="px-4 py-2 rounded-lg bg-[#10B981] hover:bg-[#0ea572] text-[#052E22] text-[13px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {sending ? "Sending..." : "Send message"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        ) : (
          /* DISCONNECTED / LINK THIS DEVICE VIEW (matches Screenshots 1 & 2) */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Sidebar: Accounts + Protect your number */}
            <div className="lg:col-span-3 space-y-4">
              <div className="space-y-2.5">
                {accounts.map((account) => {
                  const isSelected = account.id === selected.id;
                  const isOnline = account.status === "CONNECTED";
                  return (
                    <button
                      key={account.id}
                      type="button"
                      onClick={() => setSelectedId(account.id)}
                      className={`w-full text-left rounded-xl p-3.5 border transition flex items-center justify-between gap-2 cursor-pointer ${
                        isSelected
                          ? "bg-[#10B981]/[0.05] border-[#10B981]/60"
                          : "bg-[#0E141F] border-white/[0.08] hover:border-white/20"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-white/[0.08] text-[#F1F5F9] text-[12px] font-semibold flex items-center justify-center shrink-0">
                          {account.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold text-[#F1F5F9] truncate">
                            {account.name}
                          </p>
                          <p className="text-[11px] text-[#8996A8] truncate">
                            {account.phoneNumber
                              ? `+${account.phoneNumber}`
                              : "Not paired"}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-medium shrink-0 ${
                          isOnline ? "text-[#10B981]" : "text-[#F59E0B]"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isOnline ? "bg-[#10B981]" : "bg-[#F59E0B]"
                          }`}
                        />
                        {isOnline ? "Online" : "Offline"}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="bg-[#0E141F] border border-white/[0.08] rounded-xl p-4 space-y-1.5">
                <h3 className="text-[13px] font-semibold text-[#F1F5F9]">
                  Protect your number
                </h3>
                <p className="text-[12px] leading-5 text-[#8996A8]">
                  This uses Baileys, an unofficial WhatsApp client. Avoid bulk
                  or unsolicited messages, which can get a number banned.
                </p>
              </div>
            </div>

            {/* Right Panel: Selected Account + Link this device */}
            <div className="lg:col-span-9 bg-[#0E141F] border border-white/[0.08] rounded-xl overflow-hidden">
              {/* Account Header */}
              <div className="px-6 py-5 border-b border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-[16px] font-bold text-[#F1F5F9]">
                    {selected.name}
                  </h2>
                  <p className="text-[12px] text-[#F59E0B] mt-1 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B]" />
                    <span>
                      {selected.status === "DISCONNECTED"
                        ? "Disconnected"
                        : selected.status}{" "}
                      · {formatLastConnected(selected.lastConnectedAt)}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyId === selected.id}
                  onClick={() => void handleDelete(selected.id)}
                  className="px-3.5 py-1.5 rounded-lg border border-red-500/35 bg-red-500/[0.03] hover:bg-red-500/10 text-[12px] font-medium text-red-400 cursor-pointer disabled:opacity-50 self-start sm:self-auto"
                >
                  Delete account
                </button>
              </div>

              {/* Link this device */}
              <div className="p-6 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h3 className="text-[15px] font-semibold text-[#F1F5F9]">
                    Link this device
                  </h3>
                  <div className="inline-flex p-1 rounded-lg bg-[#090D16] border border-white/[0.08] self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setLinkMethod("qr")}
                      className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition cursor-pointer ${
                        linkMethod === "qr"
                          ? "bg-white/[0.1] text-[#F1F5F9]"
                          : "text-[#8996A8] hover:text-[#F1F5F9]"
                      }`}
                    >
                      Scan QR code
                    </button>
                    <button
                      type="button"
                      onClick={() => setLinkMethod("phone")}
                      className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition cursor-pointer ${
                        linkMethod === "phone"
                          ? "bg-white/[0.1] text-[#F1F5F9]"
                          : "text-[#8996A8] hover:text-[#F1F5F9]"
                      }`}
                    >
                      Use phone number
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                  {/* 3-Step Instructions */}
                  <div className="md:col-span-6 space-y-5 pt-2">
                    <div className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full border border-[#10B981]/50 text-[#10B981] text-[12px] font-semibold flex items-center justify-center shrink-0">
                        1
                      </span>
                      <div>
                        <p className="text-[13px] font-semibold text-[#F1F5F9]">
                          Open WhatsApp on your phone
                        </p>
                        <p className="text-[12px] text-[#8996A8] mt-0.5">
                          Use the number you want to link.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full border border-[#10B981]/50 text-[#10B981] text-[12px] font-semibold flex items-center justify-center shrink-0">
                        2
                      </span>
                      <div>
                        <p className="text-[13px] font-semibold text-[#F1F5F9]">
                          Go to Linked devices
                        </p>
                        <p className="text-[12px] text-[#8996A8] mt-0.5">
                          Settings, then Linked devices, then Link a device.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full border border-[#10B981]/50 text-[#10B981] text-[12px] font-semibold flex items-center justify-center shrink-0">
                        3
                      </span>
                      <div>
                        <p className="text-[13px] font-semibold text-[#F1F5F9]">
                          {linkMethod === "qr"
                            ? "Scan the code"
                            : "Enter the pairing code"}
                        </p>
                        <p className="text-[12px] text-[#8996A8] mt-0.5">
                          {linkMethod === "qr"
                            ? "Point your phone camera at the QR code on this screen."
                            : 'Tap "Link with phone number instead", then type the code.'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Right Action Box */}
                  <div className="md:col-span-6 bg-[#090D16] border border-white/[0.06] rounded-xl p-6 flex flex-col items-center justify-center min-h-[260px]">
                    {linkMethod === "qr" ? (
                      <div className="flex flex-col items-center gap-4 w-full">
                        {qrDataUrl && !qrExpired ? (
                          <div className="flex flex-col items-center gap-2">
                            <div className="p-3 bg-white rounded-xl">
                              <img
                                src={qrDataUrl}
                                alt="WhatsApp QR Code"
                                className="w-44 h-44"
                              />
                            </div>
                            {qrSecondsLeft !== null && (
                              <span className="text-[11px] text-[#8996A8]">
                                Expires in {qrSecondsLeft}s
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="w-44 h-44 rounded-xl border border-dashed border-white/[0.15] flex items-center justify-center text-[12px] text-[#8996A8] text-center px-4">
                            {busyId === selected.id ? (
                              <Loader2 className="w-5 h-5 animate-spin text-[#10B981]" />
                            ) : qrExpired ? (
                              "QR expired. Generate a fresh code."
                            ) : (
                              "QR appears here"
                            )}
                          </div>
                        )}

                        <button
                          type="button"
                          disabled={busyId === selected.id}
                          onClick={() =>
                            void handleAction(
                              selected.id,
                              qrCode || qrExpired ? "reconnect" : "connect",
                            )
                          }
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#10B981] hover:bg-[#0ea572] text-[#052E22] text-[13px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {qrCode && !qrExpired && (
                            <RefreshCw className="w-3.5 h-3.5" />
                          )}
                          {qrCode && !qrExpired
                            ? "Refresh QR code"
                            : "Generate QR code"}
                        </button>
                      </div>
                    ) : (
                      <div className="w-full max-w-xs space-y-3">
                        <div className="space-y-1.5">
                          <label
                            htmlFor="pairing-phone"
                            className="block text-[12px] font-medium text-[#F1F5F9]"
                          >
                            WhatsApp number
                          </label>
                          <input
                            id="pairing-phone"
                            type="text"
                            value={pairingPhone}
                            onChange={(e) => setPairingPhone(e.target.value)}
                            placeholder="94771234567"
                            className="w-full px-3.5 py-2.5 rounded-lg bg-[#0E141F] border border-white/[0.1] text-[13px] text-[#F1F5F9] placeholder:text-[#64748B] focus:outline-none focus:border-[#10B981]"
                          />
                          <p className="text-[11px] text-[#8996A8]">
                            Include country code, without + or spaces.
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={pairingLoading || !pairingPhone.trim()}
                          onClick={() => void handleGetPairingCode(selected.id)}
                          className="w-full py-2.5 rounded-lg bg-[#10B981] hover:bg-[#0ea572] text-[#052E22] text-[13px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {pairingLoading
                            ? "Generating..."
                            : "Get pairing code"}
                        </button>

                        {pairingCode && (
                          <div className="p-3 rounded-lg bg-[#0E141F] border border-[#10B981]/40 text-center">
                            <p className="text-[11px] text-[#8996A8]">
                              Enter this code on your phone
                            </p>
                            <p className="text-[20px] font-bold tracking-widest text-[#10B981] mt-1">
                              {pairingCode}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
