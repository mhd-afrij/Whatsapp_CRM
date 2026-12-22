"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import QRCode from "qrcode";
import {
  CheckCircle2,
  Clock,
  Link2Off,
  Loader2,
  MessageSquare,
  Plus,
  QrCode,
  RefreshCw,
  Send,
  Trash2,
  Unplug,
  Wifi,
  WifiOff,
} from "lucide-react";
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

export default function WhatsAppAccountsPage() {
  const [accounts, setAccounts] = useState<WhatsAppAccount[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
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
      // Keep the last known data; the polling fallback retries.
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
        setMessages([]);
        setChats([]);
        setActiveChat(null);
      });
      return;
    }

    queueMicrotask(() => {
      setActiveChat(null);
      setQrCode(null);
      setQrExpiresAt(null);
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

  // Slow REST fallback only while the realtime socket is unavailable.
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
    QRCode.toDataURL(qrCode, { width: 220, margin: 2 })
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
      setSelectedId(response.data.id);
      setToast(`Created account "${response.data.name}".`);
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
        "Unlink this WhatsApp session? You will need to scan a new QR code.",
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
      setToast(`Action "${action}" completed.`);
      if (action === "unlink" || action === "disconnect") {
        setQrCode(null);
        setQrExpiresAt(null);
      }
    } catch (err) {
      setError(errorMessage(err, `Failed to ${action} account`));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (accountId: string) => {
    if (!window.confirm("Remove this WhatsApp account and its saved session?")) {
      return;
    }
    setError(null);
    setBusyId(accountId);
    try {
      await apiRequest(`/api/whatsapp/accounts/${accountId}`, {
        method: "DELETE",
      });
      if (selectedId === accountId) setSelectedId(null);
      await loadAccounts();
    } catch (err) {
      setError(errorMessage(err, "Failed to delete account"));
    } finally {
      setBusyId(null);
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
    } catch (err) {
      setError(errorMessage(err, "Failed to send message"));
    } finally {
      setSending(false);
    }
  };

  const handleRefreshQr = async (accountId: string) => {
    setError(null);
    setBusyId(accountId);
    try {
      const res = await apiRequest<{
        data: { qr: string | null; expiresAt: string | null } | null;
      }>(`/api/whatsapp/accounts/${accountId}/qr/refresh`, { method: "POST" });
      setQrCode(res.data?.qr ?? null);
      setQrExpiresAt(res.data?.expiresAt ?? null);
      setToast("Requested fresh QR code.");
      await loadAccounts();
    } catch (err) {
      setError(errorMessage(err, "Failed to refresh QR code"));
    } finally {
      setBusyId(null);
    }
  };

  const selected = accounts.find((account) => account.id === selectedId) ?? null;
  const connectedCount = accounts.filter((a) => a.status === "CONNECTED").length;
  const disconnectedCount = accounts.length - connectedCount;
  const visibleMessages = activeChat
    ? messages.filter((message) => message.remoteJid === activeChat)
    : messages;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-[28px] leading-9 font-bold text-[#F1F5F9]">
              WhatsApp Accounts (Baileys)
            </h1>
            <p className="text-[14px] text-[#8996A8] mt-1">
              Connect and manage multiple independent WhatsApp sessions
            </p>
          </div>
          <form onSubmit={handleAddAccount} className="flex items-center gap-2">
            <input
              type="text"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="Account label (e.g. Sales Line)"
              className="px-3 py-2 rounded-lg bg-white/[0.04] border border-white/[0.08] text-[13px] text-[#F1F5F9] placeholder:text-[#8996A8]"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#00D6A0] text-[#080C12] text-[13px] font-semibold cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              Add Account
            </button>
          </form>
        </div>

        <div className="flex items-center gap-2 text-[12px] text-[#8996A8]">
          {realtimeConnected ? (
            <>
              <Wifi className="w-3.5 h-3.5 text-[#00D6A0]" /> Live updates
            </>
          ) : (
            <>
              <WifiOff className="w-3.5 h-3.5" /> Polling fallback (15s)
            </>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-[#111923]/90 border border-white/[0.08] rounded-xl p-4">
            <p className="text-[11px] uppercase tracking-wide text-[#8996A8]">Total Accounts</p>
            <p className="text-[22px] font-bold text-[#F1F5F9] mt-1">{accounts.length}</p>
          </div>
          <div className="bg-[#111923]/90 border border-white/[0.08] rounded-xl p-4">
            <p className="text-[11px] uppercase tracking-wide text-[#8996A8]">Connected</p>
            <p className="text-[22px] font-bold text-[#00D6A0] mt-1">{connectedCount}</p>
          </div>
          <div className="bg-[#111923]/90 border border-white/[0.08] rounded-xl p-4">
            <p className="text-[11px] uppercase tracking-wide text-[#8996A8]">Disconnected</p>
            <p className="text-[22px] font-bold text-[#F59E0B] mt-1">{disconnectedCount}</p>
          </div>
          <div className="bg-[#111923]/90 border border-white/[0.08] rounded-xl p-4">
            <p className="text-[11px] uppercase tracking-wide text-[#8996A8]">
              Active Chats / Msgs
            </p>
            <p className="text-[22px] font-bold text-[#F1F5F9] mt-1">
              {details?.stats.activeChats ?? chats.length} /{" "}
              {details?.stats.totalMessages ?? messages.length}
            </p>
          </div>
        </div>

        {toast && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[13px] flex items-center justify-between gap-3">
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
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-[13px] flex items-center justify-between gap-3">
            <span>{error}</span>
            {/auth|token|sign in/i.test(error) && (
              <a
                href="/login"
                className="px-3 py-1 rounded-lg bg-[#00D6A0] text-[#080C12] font-semibold text-[12px] shrink-0"
              >
                Sign In Now
              </a>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Accounts List */}
          <div className="lg:col-span-5 space-y-3">
            {accounts.length === 0 ? (
              <div className="bg-[#111923]/90 border border-white/[0.08] rounded-2xl p-6 text-[13px] text-[#8996A8]">
                No WhatsApp accounts yet. Add an account above to generate a QR
                code.
              </div>
            ) : (
              accounts.map((account) => (
                <div
                  key={account.id}
                  onClick={() => setSelectedId(account.id)}
                  className={`bg-[#111923]/90 border rounded-2xl p-4 cursor-pointer transition ${
                    selectedId === account.id
                      ? "border-[#00D6A0]/50"
                      : "border-white/[0.08] hover:border-white/20"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <MessageSquare className="w-4 h-4 text-[#00D6A0]" />
                      <span className="font-semibold text-[#F1F5F9] text-[14px]">
                        {account.name}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-white/[0.06] text-[#00D6A0]">
                      {account.status}
                    </span>
                  </div>
                  <p className="text-[12px] text-[#8996A8] mt-1 font-mono">
                    {account.phoneNumber || "Not paired"}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === account.id}
                      onClick={(event) => {
                        event.stopPropagation();
                        void handleAction(account.id, "connect");
                      }}
                      className="px-2.5 py-1 rounded-md bg-[#00D6A0]/15 text-[#00D6A0] text-[12px] font-medium disabled:opacity-50"
                    >
                      Connect
                    </button>
                    <button
                      type="button"
                      disabled={busyId === account.id}
                      onClick={(event) => {
                        event.stopPropagation();
                        void handleAction(account.id, "reconnect");
                      }}
                      className="px-2.5 py-1 rounded-md bg-white/[0.06] text-[#F1F5F9] text-[12px] inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      <RefreshCw className="w-3 h-3" /> Reconnect
                    </button>
                    <button
                      type="button"
                      disabled={busyId === account.id}
                      onClick={(event) => {
                        event.stopPropagation();
                        void handleAction(account.id, "disconnect");
                      }}
                      className="px-2.5 py-1 rounded-md bg-white/[0.06] text-[#8996A8] text-[12px] inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      <Unplug className="w-3 h-3" /> Disconnect
                    </button>
                    <button
                      type="button"
                      disabled={busyId === account.id}
                      onClick={(event) => {
                        event.stopPropagation();
                        void handleAction(account.id, "unlink");
                      }}
                      className="px-2.5 py-1 rounded-md bg-white/[0.06] text-[#F59E0B] text-[12px] inline-flex items-center gap-1 disabled:opacity-50"
                      title="Discard the saved session and pair again"
                    >
                      <Link2Off className="w-3 h-3" /> Unlink
                    </button>
                    <button
                      type="button"
                      disabled={busyId === account.id}
                      onClick={(event) => {
                        event.stopPropagation();
                        void handleDelete(account.id);
                      }}
                      className="ms-auto p-1 text-red-400 hover:text-red-300 disabled:opacity-50"
                      title="Remove account"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Selected Account QR, chats and messaging */}
          <div className="lg:col-span-7 bg-[#111923]/90 border border-white/[0.08] rounded-2xl p-6 space-y-6">
            {!selected ? (
              <p className="text-[14px] text-[#8996A8]">
                Select a WhatsApp account to view its QR code, chats, and
                messages.
              </p>
            ) : (
              <>
                <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
                  <div>
                    <h2 className="text-[18px] font-bold text-[#F1F5F9]">
                      {selected.name}
                    </h2>
                    <p className="text-[12px] font-mono text-[#8996A8]">
                      Status: {selected.status}
                    </p>
                  </div>
                  {selected.status === "CONNECTED" ? (
                    <span className="inline-flex items-center gap-1.5 text-[#00D6A0] text-[13px] font-semibold">
                      <CheckCircle2 className="w-4 h-4" /> Connected
                    </span>
                  ) : selected.status === "CONNECTING" ||
                    selected.status === "RECONNECTING" ? (
                    <span className="inline-flex items-center gap-1.5 text-[#00B8D9] text-[13px]">
                      <Loader2 className="w-4 h-4 animate-spin" />{" "}
                      {selected.status}
                    </span>
                  ) : null}
                </div>

                {selected.status !== "CONNECTED" && (
                  <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-3">
                    <div className="text-[13px] font-semibold text-[#F1F5F9]">
                      Or Link with Phone Number (OTP Pairing Code)
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={pairingPhone}
                        onChange={(e) => setPairingPhone(e.target.value)}
                        placeholder="Phone with country code (e.g. 94771234567)"
                        className="flex-1 px-3 py-2 rounded-lg bg-[#080C12] border border-white/[0.08] text-[13px] text-[#F1F5F9]"
                      />
                      <button
                        type="button"
                        disabled={pairingLoading || !pairingPhone.trim()}
                        onClick={async () => {
                          if (!selectedId || !pairingPhone.trim()) return;
                          setPairingLoading(true);
                          setError(null);
                          try {
                            const res = await apiRequest<{
                              data: { pairingCode: string };
                            }>(`/api/whatsapp/accounts/${selectedId}/pairing-code`, {
                              method: "POST",
                              body: JSON.stringify({ phoneNumber: pairingPhone.trim() }),
                            });
                            setPairingCode(res.data.pairingCode);
                          } catch (err) {
                            setError(errorMessage(err, "Failed to get pairing code"));
                          } finally {
                            setPairingLoading(false);
                          }
                        }}
                        className="px-4 py-2 rounded-lg bg-[#00D6A0] text-[#080C12] text-[13px] font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        {pairingLoading ? "Generating..." : "Get Pairing Code"}
                      </button>
                    </div>
                    {pairingCode && (
                      <div className="p-3 rounded-lg bg-[#080C12] border border-[#00D6A0]/30 space-y-1">
                        <p className="text-[11px] text-[#8996A8]">
                          WhatsApp → Linked Devices → Link a Device → Link with phone number instead:
                        </p>
                        <p className="text-[22px] font-mono font-bold tracking-widest text-[#00D6A0]">
                          {pairingCode}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {selected.status !== "CONNECTED" && (
                  <div className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[13px] font-semibold text-[#F1F5F9]">
                        <QrCode className="w-4 h-4 text-[#00D6A0]" />
                        QR Pairing
                      </div>
                      <div className="flex items-center gap-2">
                        {qrSecondsLeft !== null && !qrExpired && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#8996A8]">
                            <Clock className="w-3 h-3" /> expires in{" "}
                            {qrSecondsLeft}s
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleRefreshQr(selected.id)}
                          disabled={busyId === selected.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.06] text-[#F1F5F9] text-[11px] font-medium hover:bg-white/[0.1] cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Refresh QR
                        </button>
                      </div>
                    </div>
                    <p className="text-[12px] text-[#8996A8]">
                      Open WhatsApp on your phone → Settings → Linked Devices → Link a Device, then scan below.
                    </p>
                    {qrDataUrl && !qrExpired ? (
                      <div className="flex flex-col items-center gap-2 p-4 bg-white rounded-xl w-fit">
                        <img
                          src={qrDataUrl}
                          alt="WhatsApp QR Code"
                          className="w-52 h-52"
                        />
                      </div>
                    ) : qrExpired ? (
                      <div className="space-y-2">
                        <p className="text-[12px] text-[#F59E0B]">
                          This QR code expired. Reconnect to generate a fresh
                          code.
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            void handleAction(selected.id, "reconnect")
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#00D6A0] text-[#080C12] text-[12px] font-semibold"
                        >
                          Reconnect
                        </button>
                      </div>
                    ) : (
                      <p className="text-[12px] text-[#8996A8]">
                        Click Connect to generate a QR code for this account.
                      </p>
                    )}
                  </div>
                )}

                <div className="bg-[#0B111A] border border-white/[0.08] rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-semibold text-[#F1F5F9]">
                      Account Details & Recent Events
                    </span>
                    <span className="text-[11px] text-[#8996A8]">
                      Inbound: {details?.stats.inboundCount ?? 0} · Outbound:{" "}
                      {details?.stats.outboundCount ?? 0}
                    </span>
                  </div>
                  <div className="text-[12px] text-[#8996A8] space-y-1">
                    <p>
                      Last connected:{" "}
                      {selected.lastConnectedAt
                        ? new Date(selected.lastConnectedAt).toLocaleString()
                        : "Never"}
                    </p>
                    {details?.recentEvents.slice(0, 4).map((ev) => (
                      <div key={ev.id} className="flex justify-between text-[11px]">
                        <span className="text-[#F1F5F9]">{ev.eventType}</span>
                        <span>{formatTime(ev.createdAt)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-1 space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[13px] font-semibold text-[#F1F5F9]">
                        Chats
                      </h3>
                      {activeChat && (
                        <button
                          type="button"
                          onClick={() => setActiveChat(null)}
                          className="text-[11px] text-[#00D6A0]"
                        >
                          All
                        </button>
                      )}
                    </div>
                    <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                      {chats.length === 0 ? (
                        <p className="text-[12px] text-[#8996A8]">
                          No chats yet.
                        </p>
                      ) : (
                        chats.map((chat) => (
                          <button
                            key={chat.id}
                            type="button"
                            onClick={() =>
                              setActiveChat((previous) =>
                                previous === chat.remoteJid
                                  ? null
                                  : chat.remoteJid,
                              )
                            }
                            className={`w-full text-left px-2.5 py-2 rounded-lg border text-[12px] ${
                              activeChat === chat.remoteJid
                                ? "border-[#00D6A0]/50 bg-[#00D6A0]/10 text-[#F1F5F9]"
                                : "border-white/[0.06] bg-white/[0.02] text-[#8996A8]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono truncate">
                                {jidLabel(chat.remoteJid)}
                              </span>
                              {chat.unreadCount > 0 && (
                                <span className="px-1.5 rounded-full bg-[#00D6A0] text-[#080C12] text-[10px] font-bold">
                                  {chat.unreadCount}
                                </span>
                              )}
                            </div>
                            {chat.lastMessageAt && (
                              <span className="text-[10px]">
                                {formatTime(chat.lastMessageAt)}
                              </span>
                            )}
                          </button>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="md:col-span-2 space-y-2">
                    <h3 className="text-[13px] font-semibold text-[#F1F5F9]">
                      {activeChat
                        ? `Messages with ${jidLabel(activeChat)}`
                        : "Recent messages"}
                    </h3>
                    <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                      {visibleMessages.length === 0 ? (
                        <p className="text-[12px] text-[#8996A8]">
                          No messages persisted for this account yet.
                        </p>
                      ) : (
                        visibleMessages.map((message) => (
                          <div
                            key={message.id}
                            className={`p-2.5 rounded-lg border text-[12px] ${
                              message.direction === "outbound"
                                ? "border-[#00D6A0]/25 bg-[#00D6A0]/10 text-[#F1F5F9]"
                                : "border-white/[0.06] bg-white/[0.02] text-[#F1F5F9]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[10px] text-[#8996A8]">
                              <span className="font-mono">
                                {message.direction === "outbound"
                                  ? "You"
                                  : jidLabel(message.remoteJid)}
                              </span>
                              <span>{formatTime(message.timestamp)}</span>
                            </div>
                            <p className="mt-1 break-words">
                              {message.content ??
                                (message.messageType === "media"
                                  ? "[media]"
                                  : "[unsupported message]")}
                            </p>
                            {message.direction === "outbound" && (
                              <span className="mt-1 inline-block text-[10px] uppercase tracking-wide text-[#8996A8]">
                                {message.status}
                              </span>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                <form onSubmit={handleSend} className="space-y-3">
                  <h3 className="text-[14px] font-semibold text-[#F1F5F9]">
                    Send Message
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      placeholder="Phone (e.g. 94771234567)"
                      className="px-3 py-2 rounded-lg bg-white/[0.04] border border-white/[0.08] text-[13px] text-[#F1F5F9]"
                    />
                    <input
                      type="text"
                      value={messageText}
                      onChange={(event) => setMessageText(event.target.value)}
                      placeholder="Message text..."
                      className="sm:col-span-2 px-3 py-2 rounded-lg bg-white/[0.04] border border-white/[0.08] text-[13px] text-[#F1F5F9]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={
                      sending || selected.status !== "CONNECTED"
                    }
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#00D6A0] text-[#080C12] text-[13px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {sending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    Send Message
                  </button>
                  {selected.status !== "CONNECTED" && (
                    <p className="text-[11px] text-[#8996A8]">
                      Connect this account before sending messages.
                    </p>
                  )}
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
