"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  Check,
  CheckCheck,
  ChevronDown,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Info,
  Loader2,
  Lock,
  Maximize2,
  MessageSquarePlus,
  Mic,
  Paperclip,
  PanelRight,
  Plus,
  RefreshCw,
  Reply,
  Search,
  Send,
  Smile,
  Square,
  Tag,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { apiRequest, resolveApiUrl } from "@/lib/api";
import {
  useWhatsAppRealtime,
  type RealtimeChat,
  type RealtimeMessage,
} from "@/hooks/useWhatsAppRealtime";

type ChatStatus = "Open" | "Pending" | "Resolved" | "Closed" | "Archived";
type ChatPriority = "Normal" | "High" | "Urgent";
type InboxFilter = "All" | "Mine" | "Unassigned" | "Open" | "Pending" | "Resolved";

interface WhatsAppAccount {
  id: string;
  name: string;
  phoneNumber: string | null;
  status: string;
}

interface TeamUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

interface CrmContact {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  location?: string | null;
  notes?: string | null;
}

interface CrmLead {
  id: string;
  title: string;
  value: number;
  probability: number;
  stage: string;
  contactId?: string | null;
}

interface CrmTask {
  id: string;
  title: string;
  status: string;
  dueDate?: string | null;
  assignedTo?: string | null;
  contactId?: string | null;
}

interface SavedReply {
  id: string;
  title: string;
  shortcut: string;
  content: string;
}

interface ThreadMessage {
  id: string;
  messageId?: string;
  kind: "incoming" | "outgoing" | "note";
  type: string;
  text: string;
  mediaUrl?: string | null;
  timestamp: string;
  status?: string;
  senderName?: string | null;
  quotedContent?: string | null;
  isEdited?: boolean;
  isDeleted?: boolean;
  author?: string;
}

interface InboxConversation {
  id: string;
  chatDbId: string;
  accountId: string;
  accountName: string;
  accountStatus: string;
  remoteJid: string;
  isGroup: boolean;
  resolvedPhone: string | null;
  contactId: string | null;
  name: string;
  initials: string;
  email: string;
  location: string;
  notes: string;
  lastMessage: string;
  lastMessageAt: string | null;
  unread: number;
  inboxStatus: ChatStatus;
  priority: ChatPriority;
  assignedUserId: string | null;
  labels: string[];
  messages: ThreadMessage[];
}

const EMOJIS = ["👍", "❤️", "😊", "🙏", "🎉", "✅", "🔥", "👋", "📦", "💬"];

function formatPhone(raw: string | null | undefined): string {
  if (!raw) return "";
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return "";
  return `+${digits}`;
}

function formatDateSeparator(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown date";
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  if (target.getTime() === today.getTime()) return "Today";
  if (target.getTime() === yesterday.getTime()) return "Yesterday";
  return date.toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
}

function formatTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (name.trim().slice(0, 2) || "WA").toUpperCase();
}

function resolveConvName(chat: RealtimeChat & {
  chatName?: string | null;
  isGroup?: boolean;
  resolvedPhone?: string | null;
}, contact?: CrmContact | null): string {
  if (chat.isGroup || chat.remoteJid.endsWith("@g.us")) {
    return chat.chatName?.trim() || "WhatsApp Group";
  }
  const formatted =
    formatPhone(chat.resolvedPhone) ||
    (chat.remoteJid.endsWith("@lid") ? "" : formatPhone(chat.remoteJid.split("@")[0]));
  return contact?.name?.trim() || chat.chatName?.trim() || formatted || "Unknown contact";
}

function mapRealtimeMsg(m: RealtimeMessage & {
  senderName?: string | null;
  quotedContent?: string | null;
  isEdited?: boolean;
  isDeleted?: boolean;
}): ThreadMessage {
  return {
    id: m.id,
    messageId: m.messageId,
    kind: m.direction === "outbound" ? "outgoing" : "incoming",
    type: m.messageType || "text",
    text:
      m.content ||
      (m.messageType === "unsupported"
        ? "This message type is not supported yet"
        : m.messageType === "image"
          ? "Photo"
          : m.messageType === "video"
            ? "Video"
            : m.messageType === "voice"
              ? "Voice note"
              : m.messageType === "document"
                ? "Document"
                : "This message type is not supported yet"),
    mediaUrl: m.mediaUrl ?? null,
    timestamp: m.timestamp,
    status: m.status,
    senderName: m.senderName ?? null,
    quotedContent: m.quotedContent ?? null,
    isEdited: Boolean(m.isEdited),
    isDeleted: Boolean(m.isDeleted),
  };
}

function MessageTicks({ status }: { status?: string }) {
  if (status === "failed") {
    return <AlertCircle className="w-3.5 h-3.5 text-[#FF8A8F]" aria-label="Failed" />;
  }
  if (status === "read") {
    return <CheckCheck className="w-3.5 h-3.5 text-[#1FD19A]" aria-label="Read" />;
  }
  if (status === "delivered") {
    return <CheckCheck className="w-3.5 h-3.5 text-[#93A1B0]" aria-label="Delivered" />;
  }
  if (status === "sent") {
    return <Check className="w-3.5 h-3.5 text-[#93A1B0]" aria-label="Sent" />;
  }
  return <Clock className="w-3.5 h-3.5 text-[#93A1B0]" aria-label="Pending" />;
}

export default function InboxPage() {
  const [currentUser, setCurrentUser] = useState<TeamUser | null>(null);
  const [teamUsers, setTeamUsers] = useState<TeamUser[]>([]);
  const [accounts, setAccounts] = useState<WhatsAppAccount[]>([]);
  const [contacts, setContacts] = useState<CrmContact[]>([]);
  const [leads, setLeads] = useState<CrmLead[]>([]);
  const [tasks, setTasks] = useState<CrmTask[]>([]);
  const [savedReplies, setSavedReplies] = useState<SavedReply[]>([]);
  const [conversations, setConversations] = useState<InboxConversation[]>([]);

  const [selectedId, setSelectedId] = useState<string>("");
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [showDetails, setShowDetails] = useState(true);
  const [mobileDetailsOpen, setMobileDetailsOpen] = useState(false);

  const [accountFilter, setAccountFilter] = useState<string>("all");
  const [activeFilter, setActiveFilter] = useState<InboxFilter>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [visibleLimit, setVisibleLimit] = useState(40);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [isPrivateNote, setIsPrivateNote] = useState(false);
  const [sending, setSending] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showSavedMenu, setShowSavedMenu] = useState(false);
  const [showSavedModal, setShowSavedModal] = useState(false);
  const [newReplyTitle, setNewReplyTitle] = useState("");
  const [newReplyShortcut, setNewReplyShortcut] = useState("");
  const [newReplyContent, setNewReplyContent] = useState("");

  const [pendingFile, setPendingFile] = useState<{
    file: File;
    previewUrl: string | null;
    progress: number;
  } | null>(null);
  const [recording, setRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [showNewChat, setShowNewChat] = useState(false);
  const [newChatAccountId, setNewChatAccountId] = useState("");
  const [newChatRecipient, setNewChatRecipient] = useState("");
  const [newChatMessage, setNewChatMessage] = useState("");

  const [editingContact, setEditingContact] = useState(false);
  const [contactForm, setContactForm] = useState({
    name: "",
    email: "",
    location: "",
    notes: "",
  });

  const [newTag, setNewTag] = useState("");
  const [showNewTask, setShowNewTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDue, setNewTaskDue] = useState("");
  const [showNewLead, setShowNewLead] = useState(false);
  const [newLeadTitle, setNewLeadTitle] = useState("");
  const [newLeadValue, setNewLeadValue] = useState("");

  const [showNewMessagesBtn, setShowNewMessagesBtn] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [nowMs, setNowMs] = useState<number>(0);
  const [replyingTo, setReplyingTo] = useState<ThreadMessage | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    msg: ThreadMessage;
    x: number;
    y: number;
  } | null>(null);
  const [viewerMedia, setViewerMedia] = useState<{
    url: string;
    type: string;
  } | null>(null);
  const [infoMessage, setInfoMessage] = useState<ThreadMessage | null>(null);
  const [localReactions, setLocalReactions] = useState<Record<string, string>>({});
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [meRes, accRes, contactsRes, leadsRes, tasksRes, srRes] =
        await Promise.all([
          apiRequest<{ user: TeamUser }>("/api/v1/auth/me").catch(() => null),
          apiRequest<{ data: WhatsAppAccount[] }>("/api/whatsapp/accounts"),
          apiRequest<{ data: CrmContact[] }>("/api/v1/contacts").catch(() => ({
            data: [] as CrmContact[],
          })),
          apiRequest<{ data: CrmLead[] }>("/api/v1/leads").catch(() => ({
            data: [] as CrmLead[],
          })),
          apiRequest<{ data: CrmTask[] }>("/api/v1/tasks").catch(() => ({
            data: [] as CrmTask[],
          })),
          apiRequest<{ data: SavedReply[] }>("/api/whatsapp/saved-replies").catch(
            () => ({ data: [] as SavedReply[] }),
          ),
        ]);

      if (meRes?.user) {
        setCurrentUser(meRes.user);
        setTeamUsers([meRes.user]);
      }
      apiRequest<{ data: TeamUser[] }>("/api/v1/auth/users")
        .then((uRes) => {
          if (uRes?.data?.length) setTeamUsers(uRes.data);
        })
        .catch(() => undefined);

      const accList = accRes.data ?? [];
      const contactList = contactsRes.data ?? [];
      setAccounts(accList);
      setContacts(contactList);
      setLeads(leadsRes.data ?? []);
      setTasks(tasksRes.data ?? []);
      setSavedReplies(srRes.data ?? []);
      if (accList.length > 0) {
        setNewChatAccountId((prev) => prev || accList[0].id);
      }

      const items: InboxConversation[] = [];
      await Promise.all(
        accList.map(async (account) => {
          const [chatsRes, msgsRes] = await Promise.all([
            apiRequest<{
              data: Array<
                RealtimeChat & {
                  assignedUserId?: string | null;
                  status?: ChatStatus;
                  labels?: string[];
                  chatName?: string | null;
                  isGroup?: boolean;
                  resolvedPhone?: string | null;
                  priority?: ChatPriority;
                }
              >;
            }>(`/api/whatsapp/accounts/${account.id}/chats`).catch(() => ({
              data: [],
            })),
            apiRequest<{ data: RealtimeMessage[] }>(
              `/api/whatsapp/accounts/${account.id}/messages`,
            ).catch(() => ({ data: [] })),
          ]);

          const msgs = msgsRes.data ?? [];
          for (const chat of chatsRes.data ?? []) {
            if (chat.remoteJid === "status@broadcast") continue;
            const chatMsgs = msgs
              .filter((m) => m.remoteJid === chat.remoteJid)
              .map(mapRealtimeMsg);
            const notesRes = await apiRequest<{
              data: Array<{
                id: string;
                authorName: string;
                content: string;
                createdAt: string;
              }>;
            }>(`/api/whatsapp/chats/${chat.id}/notes`).catch(() => ({
              data: [],
            }));
            const notesMsgs: ThreadMessage[] = (notesRes.data ?? []).map((n) => ({
              id: `note:${n.id}`,
              kind: "note",
              type: "note",
              text: n.content,
              timestamp: n.createdAt,
              author: n.authorName,
            }));

            const combined = [...chatMsgs, ...notesMsgs].sort((a, b) =>
              a.timestamp.localeCompare(b.timestamp),
            );
            const contact =
              contactList.find((c) => c.id === chat.contactId) ?? null;
            const displayName = resolveConvName(chat, contact);
            const last = combined[combined.length - 1];

            items.push({
              id: `wa:${account.id}:${chat.remoteJid}`,
              chatDbId: chat.id,
              accountId: account.id,
              accountName: account.name,
              accountStatus: account.status,
              remoteJid: chat.remoteJid,
              isGroup: Boolean(chat.isGroup || chat.remoteJid.endsWith("@g.us")),
              resolvedPhone:
                formatPhone(chat.resolvedPhone) ||
                (!chat.remoteJid.endsWith("@lid") &&
                !chat.remoteJid.endsWith("@g.us")
                  ? formatPhone(chat.remoteJid.split("@")[0])
                  : null) ||
                null,
              contactId: chat.contactId ?? null,
              name: displayName,
              initials: initialsOf(displayName),
              email: contact?.email ?? "",
              location: contact?.location ?? "",
              notes: contact?.notes ?? "",
              lastMessage: last?.text || "No messages yet",
              lastMessageAt: chat.lastMessageAt ?? last?.timestamp ?? null,
              unread: chat.unreadCount || 0,
              inboxStatus: chat.status || "Open",
              priority: chat.priority || "Normal",
              assignedUserId: chat.assignedUserId ?? null,
              labels: chat.labels ?? [],
              messages: combined,
            });
          }
        }),
      );

      items.sort((a, b) =>
        (b.lastMessageAt ?? "").localeCompare(a.lastMessageAt ?? ""),
      );
      setConversations(items);
      if (items.length > 0) {
        setSelectedId((prev) =>
          prev && items.some((c) => c.id === prev) ? prev : items[0].id,
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load Shared Inbox",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setNowMs(Date.now());
      void loadAll();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadAll]);

  useWhatsAppRealtime({
    onStatus: (payload) => {
      setAccounts((prev) =>
        prev.map((a) =>
          a.id === payload.accountId ? { ...a, status: payload.status } : a,
        ),
      );
      setConversations((prev) =>
        prev.map((c) =>
          c.accountId === payload.accountId
            ? { ...c, accountStatus: payload.status }
            : c,
        ),
      );
    },
    onMessageUpdated: (payload) => {
      const mapped = mapRealtimeMsg(payload.message);
      setConversations((prev) =>
        prev.map((c) => {
          if (c.accountId !== payload.accountId) return c;
          const hasTarget = c.messages.some(
            (m) =>
              m.id === mapped.id ||
              (mapped.messageId && m.messageId === mapped.messageId),
          );
          if (!hasTarget) return c;
          return {
            ...c,
            messages: c.messages.map((m) =>
              m.id === mapped.id ||
              (mapped.messageId && m.messageId === mapped.messageId)
                ? { ...m, ...mapped }
                : m,
            ),
          };
        }),
      );
    },
    onMessage: (payload) => {
      if (payload.message.remoteJid === "status@broadcast") return;
      const convId = `wa:${payload.accountId}:${payload.message.remoteJid}`;
      const mapped = mapRealtimeMsg(payload.message);
      const account = accounts.find((a) => a.id === payload.accountId);
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === convId);
        if (!exists && account) {
          return [
            {
              id: convId,
              chatDbId: "",
              accountId: payload.accountId,
              accountName: account.name,
              accountStatus: account.status,
              remoteJid: payload.message.remoteJid,
              isGroup: payload.message.remoteJid.endsWith("@g.us"),
              resolvedPhone:
                !payload.message.remoteJid.endsWith("@lid") &&
                !payload.message.remoteJid.endsWith("@g.us")
                  ? formatPhone(payload.message.remoteJid.split("@")[0]) || null
                  : null,
              contactId: null,
              name:
                (!payload.message.remoteJid.endsWith("@lid") &&
                !payload.message.remoteJid.endsWith("@g.us")
                  ? formatPhone(payload.message.remoteJid.split("@")[0])
                  : null) || "Unknown contact",
              initials: "WA",
              email: "",
              location: "",
              notes: "",
              lastMessage: mapped.text,
              lastMessageAt: mapped.timestamp,
              unread: payload.message.direction === "inbound" ? 1 : 0,
              inboxStatus: "Open",
              priority: "Normal",
              assignedUserId: null,
              labels: [],
              messages: [mapped],
            },
            ...prev,
          ];
        }
        return prev
          .map((c) => {
            if (c.id !== convId) return c;
            const nextMsgs = c.messages.some((m) => m.id === mapped.id)
              ? c.messages.map((m) => (m.id === mapped.id ? mapped : m))
              : [...c.messages, mapped];
            return {
              ...c,
              messages: nextMsgs,
              lastMessage: mapped.text,
              lastMessageAt: mapped.timestamp,
              unread:
                payload.message.direction === "inbound" && selectedId !== convId
                  ? c.unread + 1
                  : c.unread,
            };
          })
          .sort((a, b) =>
            (b.lastMessageAt ?? "").localeCompare(a.lastMessageAt ?? ""),
          );
      });
      if (convId === selectedId && scrollContainerRef.current) {
        const el = scrollContainerRef.current;
        const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
        if (!nearBottom) setShowNewMessagesBtn(true);
      }
    },
  });

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === selectedId) ?? null,
    [conversations, selectedId],
  );

  const selectConversation = (conv: InboxConversation) => {
    setSelectedId(conv.id);
    setMobileShowChat(true);
    setShowNewMessagesBtn(false);
    setContactForm({
      name: conv.name,
      email: conv.email,
      location: conv.location,
      notes: conv.notes,
    });
    setEditingContact(false);
    if (conv.unread > 0 && conv.chatDbId) {
      setConversations((prev) =>
        prev.map((c) => (c.id === conv.id ? { ...c, unread: 0 } : c)),
      );
      void apiRequest(`/api/whatsapp/chats/${conv.chatDbId}/read`, {
        method: "PATCH",
      }).catch(() => undefined);
    }
    setTimeout(scrollToBottom, 50);
  };

  const filteredConversations = useMemo(() => {
    return conversations.filter((conv) => {
      if (accountFilter !== "all" && conv.accountId !== accountFilter) {
        return false;
      }
      if (activeFilter === "Mine") {
        if (!currentUser || conv.assignedUserId !== currentUser.id) return false;
      } else if (activeFilter === "Unassigned") {
        if (conv.assignedUserId !== null) return false;
      } else if (
        activeFilter === "Open" ||
        activeFilter === "Pending" ||
        activeFilter === "Resolved"
      ) {
        if (conv.inboxStatus !== activeFilter) return false;
      }
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        conv.name.toLowerCase().includes(q) ||
        (conv.resolvedPhone ?? "").toLowerCase().includes(q) ||
        conv.lastMessage.toLowerCase().includes(q) ||
        conv.messages.some((m) => m.text.toLowerCase().includes(q))
      );
    });
  }, [
    conversations,
    accountFilter,
    activeFilter,
    currentUser,
    searchQuery,
  ]);

  const draft = activeConv ? drafts[activeConv.id] ?? "" : "";
  const setDraft = (value: string) => {
    if (!activeConv) return;
    setDrafts((prev) => ({ ...prev, [activeConv.id]: value }));
    setShowSavedMenu(value.startsWith("/"));
  };

  const scrollToBottom = () => {
    const el = scrollContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
      setShowNewMessagesBtn(false);
    }
  };

  const handleLoadOlder = async () => {
    if (!activeConv?.chatDbId || loadingOlder || activeConv.messages.length === 0) {
      return;
    }
    const oldest = activeConv.messages.find((m) => m.kind !== "note");
    if (!oldest) return;
    setLoadingOlder(true);
    try {
      const res = await apiRequest<{ data: RealtimeMessage[] }>(
        `/api/whatsapp/chats/${activeConv.chatDbId}/messages?cursor=${encodeURIComponent(oldest.timestamp)}&limit=30`,
      );
      const older = (res.data ?? []).map(mapRealtimeMsg);
      if (older.length > 0) {
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== activeConv.id) return c;
            const existingIds = new Set(c.messages.map((m) => m.id));
            const unique = older.filter((m) => !existingIds.has(m.id));
            return { ...c, messages: [...unique, ...c.messages] };
          }),
        );
      }
    } catch {
      // Ignore pagination failure
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleSendMessage = async (retryText?: string) => {
    if (!activeConv) return;
    const text = (retryText ?? draft).trim();
    if (!text && !pendingFile) return;
    setActionError(null);
    setSending(true);

    try {
      if (isPrivateNote) {
        if (!activeConv.chatDbId) {
          throw new Error("Cannot add a private note before chat is synced");
        }
        const res = await apiRequest<{
          data: { id: string; authorName: string; content: string; createdAt: string };
        }>(`/api/whatsapp/chats/${activeConv.chatDbId}/notes`, {
          method: "POST",
          body: JSON.stringify({ content: text }),
        });
        const noteMsg: ThreadMessage = {
          id: `note:${res.data.id}`,
          kind: "note",
          type: "note",
          text: res.data.content,
          timestamp: res.data.createdAt,
          author: res.data.authorName,
        };
        setConversations((prev) =>
          prev.map((c) =>
            c.id === activeConv.id
              ? { ...c, messages: [...c.messages, noteMsg] }
              : c,
          ),
        );
        setDraft("");
        return;
      }

      if (activeConv.accountStatus !== "CONNECTED") {
        throw new Error("WhatsApp account is disconnected. Connect it first.");
      }

      let mediaId: string | undefined;
      let mediaUrl: string | undefined;
      let messageType = "text";

      if (pendingFile) {
        setPendingFile((p) => (p ? { ...p, progress: 45 } : null));
        const rawMime = pendingFile.file.type.toLowerCase();
        const fileName = pendingFile.file.name;
        const mimeType =
          rawMime === "image/pjpeg" ||
          ((!rawMime || rawMime === "application/octet-stream") &&
            /\.(jpe?g|jfif)$/i.test(fileName))
            ? "image/jpeg"
            : rawMime || "application/octet-stream";

        const bytes = new Uint8Array(await pendingFile.file.arrayBuffer());
        let binary = "";
        for (let i = 0; i < bytes.length; i += 0x8000) {
          binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        }
        const contentBase64 = btoa(binary);

        const uploadRes = await apiRequest<{
          data: { id: string; mimeType: string };
        }>("/api/whatsapp/media", {
          method: "POST",
          body: JSON.stringify({
            accountId: activeConv.accountId,
            chatId: activeConv.chatDbId || "general",
            fileName,
            mimeType,
            size: pendingFile.file.size,
            contentBase64,
          }),
        });
        setPendingFile((p) => (p ? { ...p, progress: 100 } : null));
        mediaId = uploadRes.data.id;
        mediaUrl = `/api/whatsapp/media/${uploadRes.data.id}/content`;
        messageType = mimeType.startsWith("image/")
          ? "image"
          : mimeType.startsWith("video/")
            ? "video"
            : mimeType.startsWith("audio/")
              ? pendingFile.file.name.startsWith("voice-")
                ? "voice"
                : "audio"
              : "document";
      }

      const endpoint = activeConv.chatDbId
        ? `/api/whatsapp/chats/${activeConv.chatDbId}/messages`
        : `/api/whatsapp/accounts/${activeConv.accountId}/messages`;

      const res = await apiRequest<{ data: RealtimeMessage }>(endpoint, {
        method: "POST",
        body: JSON.stringify({
          to: activeConv.remoteJid,
          text: text || pendingFile?.file.name || "",
          messageType,
          mediaId,
          mediaUrl,
          ...(replyingTo
            ? {
                quotedMessageId: replyingTo.messageId || replyingTo.id,
                quotedContent: replyingTo.text,
                quotedFromMe: replyingTo.kind === "outgoing",
              }
            : {}),
        }),
      });
      const sentMsg = mapRealtimeMsg(res.data);
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConv.id
            ? {
                ...c,
                messages: c.messages.some((m) => m.id === sentMsg.id)
                  ? c.messages
                  : [...c.messages, sentMsg],
                lastMessage: sentMsg.text,
                lastMessageAt: sentMsg.timestamp,
              }
            : c,
        ),
      );
      if (!retryText) setDraft("");
      setReplyingTo(null);
      if (pendingFile?.previewUrl) URL.revokeObjectURL(pendingFile.previewUrl);
      setPendingFile(null);
      setTimeout(scrollToBottom, 50);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to send message",
      );
    } finally {
      setSending(false);
    }
  };

  const handleFileSelect = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setActionError("File must be 25 MB or smaller.");
      return;
    }
    const previewUrl = file.type.startsWith("image/")
      ? URL.createObjectURL(file)
      : null;
    setPendingFile({ file, previewUrl, progress: 0 });
    event.target.value = "";
  };

  const handleToggleVoiceRecord = async () => {
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: "audio/ogg" });
        const file = new File([blob], `voice-${Date.now()}.ogg`, {
          type: "audio/ogg",
        });
        setPendingFile({ file, previewUrl: null, progress: 0 });
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setActionError("Microphone access denied or unavailable.");
    }
  };

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void handleSendMessage();
    }
  };

  const handleAssign = async (userId: string | null) => {
    if (!activeConv?.chatDbId) return;
    try {
      await apiRequest(`/api/whatsapp/chats/${activeConv.chatDbId}/assign`, {
        method: "PATCH",
        body: JSON.stringify({ userId }),
      });
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConv.id ? { ...c, assignedUserId: userId } : c,
        ),
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to update assignment",
      );
    }
  };

  const handleStatusChange = async (status: ChatStatus) => {
    if (!activeConv?.chatDbId) return;
    try {
      await apiRequest(`/api/whatsapp/chats/${activeConv.chatDbId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConv.id ? { ...c, inboxStatus: status } : c,
        ),
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to update status",
      );
    }
  };

  const handlePriorityChange = async (priority: ChatPriority) => {
    if (!activeConv?.chatDbId) return;
    try {
      await apiRequest(`/api/whatsapp/chats/${activeConv.chatDbId}/priority`, {
        method: "PATCH",
        body: JSON.stringify({ priority }),
      });
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConv.id ? { ...c, priority } : c,
        ),
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to update priority",
      );
    }
  };

  const handleUpdateLabels = async (labels: string[]) => {
    if (!activeConv?.chatDbId) return;
    try {
      await apiRequest(`/api/whatsapp/chats/${activeConv.chatDbId}/labels`, {
        method: "PATCH",
        body: JSON.stringify({ labels }),
      });
      setConversations((prev) =>
        prev.map((c) => (c.id === activeConv.id ? { ...c, labels } : c)),
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to update tags",
      );
    }
  };

  const handleSaveContact = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeConv) return;
    try {
      if (activeConv.contactId) {
        await apiRequest(`/api/whatsapp/contacts/${activeConv.contactId}`, {
          method: "PATCH",
          body: JSON.stringify(contactForm),
        });
      } else {
        const res = await apiRequest<{ data: CrmContact }>("/api/v1/contacts", {
          method: "POST",
          body: JSON.stringify({
            name: contactForm.name || activeConv.name,
            phone: activeConv.resolvedPhone || activeConv.remoteJid,
            email: contactForm.email || undefined,
            location: contactForm.location || undefined,
            notes: contactForm.notes || undefined,
          }),
        });
        setContacts((prev) => [...prev, res.data]);
      }
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConv.id
            ? {
                ...c,
                name: contactForm.name || c.name,
                initials: initialsOf(contactForm.name || c.name),
                email: contactForm.email,
                location: contactForm.location,
                notes: contactForm.notes,
              }
            : c,
        ),
      );
      setEditingContact(false);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to save contact",
      );
    }
  };

  const handleCreateTask = async (event: FormEvent) => {
    event.preventDefault();
    if (!newTaskTitle.trim() || !activeConv) return;
    try {
      const res = await apiRequest<{ data: CrmTask }>("/api/v1/tasks", {
        method: "POST",
        body: JSON.stringify({
          title: newTaskTitle.trim(),
          dueDate: newTaskDue || undefined,
          contactId: activeConv.contactId || undefined,
          assignedTo: currentUser?.id,
        }),
      });
      setTasks((prev) => [res.data, ...prev]);
      setNewTaskTitle("");
      setNewTaskDue("");
      setShowNewTask(false);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to create task",
      );
    }
  };

  const handleToggleTask = async (task: CrmTask) => {
    const nextStatus = task.status === "Completed" ? "Open" : "Completed";
    try {
      await apiRequest(`/api/v1/tasks/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      setTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t)),
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to update task",
      );
    }
  };

  const handleCreateLead = async (event: FormEvent) => {
    event.preventDefault();
    if (!newLeadTitle.trim() || !activeConv) return;
    try {
      const res = await apiRequest<{ data: CrmLead }>("/api/v1/leads", {
        method: "POST",
        body: JSON.stringify({
          title: newLeadTitle.trim(),
          value: Number(newLeadValue) || 0,
          probability: 50,
          stage: "Qualified",
          contactId: activeConv.contactId || undefined,
        }),
      });
      setLeads((prev) => [res.data, ...prev]);
      setNewLeadTitle("");
      setNewLeadValue("");
      setShowNewLead(false);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to create lead",
      );
    }
  };

  const handleStartNewChat = async (event: FormEvent) => {
    event.preventDefault();
    if (!newChatAccountId || !newChatRecipient.trim() || !newChatMessage.trim()) {
      return;
    }
    setSending(true);
    setActionError(null);
    try {
      await apiRequest(`/api/whatsapp/accounts/${newChatAccountId}/messages`, {
        method: "POST",
        body: JSON.stringify({
          to: newChatRecipient.trim(),
          text: newChatMessage.trim(),
        }),
      });
      setShowNewChat(false);
      setNewChatRecipient("");
      setNewChatMessage("");
      await loadAll();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to start chat",
      );
    } finally {
      setSending(false);
    }
  };

  const handleSaveReply = async (event: FormEvent) => {
    event.preventDefault();
    if (!newReplyTitle.trim() || !newReplyShortcut.trim() || !newReplyContent.trim()) {
      return;
    }
    try {
      const res = await apiRequest<{ data: SavedReply }>(
        "/api/whatsapp/saved-replies",
        {
          method: "POST",
          body: JSON.stringify({
            title: newReplyTitle.trim(),
            shortcut: newReplyShortcut.trim().startsWith("/")
              ? newReplyShortcut.trim()
              : `/${newReplyShortcut.trim()}`,
            content: newReplyContent.trim(),
          }),
        },
      );
      setSavedReplies((prev) => [res.data, ...prev]);
      setNewReplyTitle("");
      setNewReplyShortcut("");
      setNewReplyContent("");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to save reply",
      );
    }
  };

  const handleDeleteSavedReply = async (id: string) => {
    try {
      await apiRequest(`/api/whatsapp/saved-replies/${id}`, {
        method: "DELETE",
      });
      setSavedReplies((prev) => prev.filter((r) => r.id !== id));
    } catch {
      // Ignore
    }
  };

  const activeLeads = useMemo(
    () =>
      activeConv?.contactId
        ? leads.filter((l) => l.contactId === activeConv.contactId)
        : [],
    [leads, activeConv],
  );

  const activeTasks = useMemo(
    () =>
      activeConv?.contactId
        ? tasks.filter((t) => t.contactId === activeConv.contactId)
        : tasks.slice(0, 5),
    [tasks, activeConv],
  );

  const detailsBody = activeConv ? (
    <div className="flex flex-col h-full overflow-y-auto divide-y divide-[#222D38] text-[#EAF0F6]">
      {/* Contact info */}
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-[13px] font-semibold">Contact</h4>
          <button
            type="button"
            onClick={() => setEditingContact((v) => !v)}
            className="text-[12px] text-[#1FD19A] hover:underline cursor-pointer"
          >
            {editingContact ? "Cancel" : "Edit contact"}
          </button>
        </div>

        {editingContact ? (
          <form onSubmit={handleSaveContact} className="space-y-2">
            <input
              type="text"
              value={contactForm.name}
              onChange={(e) =>
                setContactForm((f) => ({ ...f, name: e.target.value }))
              }
              placeholder="Name"
              aria-label="Contact name"
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0A0F14] border border-[#344453] text-[12px]"
            />
            <input
              type="email"
              value={contactForm.email}
              onChange={(e) =>
                setContactForm((f) => ({ ...f, email: e.target.value }))
              }
              placeholder="Email"
              aria-label="Contact email"
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0A0F14] border border-[#344453] text-[12px]"
            />
            <input
              type="text"
              value={contactForm.location}
              onChange={(e) =>
                setContactForm((f) => ({ ...f, location: e.target.value }))
              }
              placeholder="Location"
              aria-label="Contact location"
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0A0F14] border border-[#344453] text-[12px]"
            />
            <textarea
              rows={2}
              value={contactForm.notes}
              onChange={(e) =>
                setContactForm((f) => ({ ...f, notes: e.target.value }))
              }
              placeholder="Contact notes"
              aria-label="Contact notes"
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0A0F14] border border-[#344453] text-[12px]"
            />
            <button
              type="submit"
              className="w-full py-1.5 rounded-lg bg-[#1FD19A] text-[#04241A] text-[12px] font-semibold cursor-pointer"
            >
              Save contact
            </button>
          </form>
        ) : (
          <div className="space-y-1.5 text-[12px]">
            <p className="font-semibold text-[14px]">{activeConv.name}</p>
            <p className="text-[#93A1B0]">
              {activeConv.resolvedPhone ||
                (activeConv.isGroup ? "Group conversation" : "Number unavailable")}
            </p>
            {activeConv.email && <p className="text-[#93A1B0]">{activeConv.email}</p>}
            {activeConv.location && (
              <p className="text-[#93A1B0]">{activeConv.location}</p>
            )}
            {activeConv.notes && (
              <p className="text-[#EAF0F6] bg-[#0A0F14] p-2 rounded-lg border border-[#222D38]">
                {activeConv.notes}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Status, Assignee, Priority */}
      <div className="p-4 space-y-3 text-[12px]">
        <h4 className="text-[13px] font-semibold">Conversation</h4>
        <div className="space-y-2">
          <label className="block">
            <span className="text-[#93A1B0]">Status</span>
            <select
              value={activeConv.inboxStatus}
              onChange={(e) => void handleStatusChange(e.target.value as ChatStatus)}
              className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-[#0A0F14] border border-[#344453] text-[12px]"
            >
              <option value="Open">Open</option>
              <option value="Pending">Pending</option>
              <option value="Resolved">Resolved</option>
            </select>
          </label>
          <label className="block">
            <span className="text-[#93A1B0]">Assignee</span>
            <select
              value={activeConv.assignedUserId ?? ""}
              onChange={(e) => void handleAssign(e.target.value || null)}
              className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-[#0A0F14] border border-[#344453] text-[12px]"
            >
              <option value="">Unassigned</option>
              {teamUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[#93A1B0]">Priority</span>
            <select
              value={activeConv.priority}
              onChange={(e) =>
                void handlePriorityChange(e.target.value as ChatPriority)
              }
              className="mt-1 w-full px-2.5 py-1.5 rounded-lg bg-[#0A0F14] border border-[#344453] text-[12px]"
            >
              <option value="Normal">Normal</option>
              <option value="High">High</option>
              <option value="Urgent">Urgent</option>
            </select>
          </label>
        </div>
      </div>

      {/* Tags */}
      <div className="p-4 space-y-2.5 text-[12px]">
        <h4 className="text-[13px] font-semibold flex items-center gap-1.5">
          <Tag className="w-3.5 h-3.5 text-[#93A1B0]" /> Tags
        </h4>
        <div className="flex flex-wrap gap-1.5">
          {activeConv.labels.length === 0 ? (
            <span className="text-[#93A1B0]">No tags yet</span>
          ) : (
            activeConv.labels.map((lbl) => (
              <span
                key={lbl}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#16202A] border border-[#253240] text-[11px]"
              >
                {lbl}
                <button
                  type="button"
                  aria-label={`Remove ${lbl}`}
                  onClick={() =>
                    void handleUpdateLabels(
                      activeConv.labels.filter((t) => t !== lbl),
                    )
                  }
                  className="text-[#93A1B0] hover:text-[#FF8A8F] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))
          )}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const val = newTag.trim();
            if (!val || activeConv.labels.includes(val)) return;
            void handleUpdateLabels([...activeConv.labels, val]);
            setNewTag("");
          }}
          className="flex gap-1.5"
        >
          <input
            type="text"
            value={newTag}
            onChange={(e) => setNewTag(e.target.value)}
            placeholder="Add tag..."
            aria-label="Add tag"
            className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#0A0F14] border border-[#344453] text-[12px]"
          />
          <button
            type="submit"
            className="px-2.5 py-1.5 rounded-lg bg-[#16202A] border border-[#344453] hover:border-[#1FD19A] cursor-pointer"
          >
            Add
          </button>
        </form>
      </div>

      {/* Lead */}
      <div className="p-4 space-y-2.5 text-[12px]">
        <div className="flex items-center justify-between">
          <h4 className="text-[13px] font-semibold">Lead</h4>
          <button
            type="button"
            onClick={() => setShowNewLead((v) => !v)}
            className="text-[#1FD19A] hover:underline cursor-pointer"
          >
            {showNewLead ? "Cancel" : "+ Create deal"}
          </button>
        </div>
        {showNewLead && (
          <form onSubmit={handleCreateLead} className="space-y-2">
            <input
              type="text"
              value={newLeadTitle}
              onChange={(e) => setNewLeadTitle(e.target.value)}
              placeholder="Deal title"
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0A0F14] border border-[#344453]"
            />
            <input
              type="number"
              value={newLeadValue}
              onChange={(e) => setNewLeadValue(e.target.value)}
              placeholder="Value"
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0A0F14] border border-[#344453]"
            />
            <button
              type="submit"
              className="w-full py-1.5 rounded-lg bg-[#1FD19A] text-[#04241A] font-semibold cursor-pointer"
            >
              Save deal
            </button>
          </form>
        )}
        {activeLeads.length === 0 ? (
          <p className="text-[#93A1B0]">No linked deal yet.</p>
        ) : (
          activeLeads.map((l) => (
            <div
              key={l.id}
              className="p-2.5 rounded-lg bg-[#0A0F14] border border-[#222D38] space-y-1"
            >
              <p className="font-medium">{l.title}</p>
              <div className="flex justify-between text-[#93A1B0]">
                <span>Value: {l.value.toLocaleString()}</span>
                <span>{l.probability}% · {l.stage}</span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Follow-up Tasks */}
      <div className="p-4 space-y-2.5 text-[12px]">
        <div className="flex items-center justify-between">
          <h4 className="text-[13px] font-semibold">Follow-up tasks</h4>
          <button
            type="button"
            onClick={() => setShowNewTask((v) => !v)}
            className="text-[#1FD19A] hover:underline cursor-pointer"
          >
            {showNewTask ? "Cancel" : "+ Task"}
          </button>
        </div>
        {showNewTask && (
          <form onSubmit={handleCreateTask} className="space-y-2">
            <input
              type="text"
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="Task title"
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0A0F14] border border-[#344453]"
            />
            <input
              type="date"
              value={newTaskDue}
              onChange={(e) => setNewTaskDue(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0A0F14] border border-[#344453]"
            />
            <button
              type="submit"
              className="w-full py-1.5 rounded-lg bg-[#1FD19A] text-[#04241A] font-semibold cursor-pointer"
            >
              Add task
            </button>
          </form>
        )}
        {activeTasks.length === 0 ? (
          <p className="text-[#93A1B0]">No follow-up tasks.</p>
        ) : (
          <div className="space-y-1.5">
            {activeTasks.map((task) => {
              const parsedDue = task.dueDate ? Date.parse(task.dueDate) : NaN;
              const overdue =
                nowMs > 0 &&
                task.status !== "Completed" &&
                !Number.isNaN(parsedDue) &&
                parsedDue < nowMs;
              const dueLabel = !task.dueDate
                ? "No due date"
                : Number.isNaN(parsedDue)
                  ? task.dueDate
                  : `${overdue ? "Overdue · " : "Due "}${new Date(parsedDue).toLocaleDateString()}`;
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => void handleToggleTask(task)}
                  className={`w-full text-left p-2.5 rounded-lg bg-[#0A0F14] border cursor-pointer ${
                    overdue ? "border-[#FF8A8F]/60" : "border-[#222D38]"
                  }`}
                >
                  <p
                    className={`font-medium ${
                      task.status === "Completed"
                        ? "line-through text-[#93A1B0]"
                        : "text-[#EAF0F6]"
                    }`}
                  >
                    {task.title}
                  </p>
                  <p
                    className={`text-[11px] mt-0.5 ${
                      overdue ? "text-[#FF8A8F]" : "text-[#93A1B0]"
                    }`}
                  >
                    {task.status === "Completed" ? "Completed" : dueLabel}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Activity log */}
      <div className="p-4 space-y-2 text-[12px]">
        <h4 className="text-[13px] font-semibold">Activity</h4>
        <div className="space-y-1.5 text-[#93A1B0]">
          {activeConv.lastMessageAt && (
            <p>Last activity · {formatTime(activeConv.lastMessageAt)}</p>
          )}
          <p>Status · {activeConv.inboxStatus}</p>
          <p>
            Assignee ·{" "}
            {teamUsers.find((u) => u.id === activeConv.assignedUserId)?.name ||
              "Unassigned"}
          </p>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <AppShell fullBleed>
      <div className="flex flex-1 w-full h-full min-h-0 overflow-hidden bg-[#0A0F14] text-[#EAF0F6]">
        {/* Column 1: Conversation List (310px) */}
        <aside
          className={`${
            mobileShowChat ? "hidden md:flex" : "flex"
          } w-full md:w-[310px] shrink-0 flex-col bg-[#0E151C] border-r border-[#222D38] overflow-hidden`}
        >
          <div className="p-3 border-b border-[#222D38] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <select
                aria-label="Filter by WhatsApp account"
                value={accountFilter}
                onChange={(e) => setAccountFilter(e.target.value)}
                className="flex-1 min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#111820] border border-[#344453] text-[12px] text-[#EAF0F6]"
              >
                <option value="all">All accounts ({accounts.length})</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setShowNewChat(true)}
                className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#1FD19A] text-[#04241A] text-[12px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                <span>New chat</span>
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#93A1B0] absolute left-2.5 top-2.5" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, number, or message..."
                aria-label="Search conversations"
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#111820] border border-[#344453] text-[12px] text-[#EAF0F6] placeholder:text-[#93A1B0]"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(["All", "Mine", "Unassigned", "Open", "Pending", "Resolved"] as InboxFilter[]).map(
                (tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveFilter(tab)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition ${
                      activeFilter === tab
                        ? "bg-[#1FD19A] text-[#04241A] font-semibold"
                        : "bg-[#111820] text-[#93A1B0] border border-[#222D38] hover:text-[#EAF0F6]"
                    }`}
                  >
                    {tab}
                  </button>
                ),
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#222D38]">
            {loading ? (
              <div className="p-6 flex items-center justify-center gap-2 text-[#93A1B0] text-[13px]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading conversations...</span>
              </div>
            ) : error ? (
              <div className="p-5 space-y-2 text-[13px] text-[#FF8A8F]">
                <p>{error}</p>
                <button
                  type="button"
                  onClick={() => void loadAll()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#344453] text-[#EAF0F6] cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Retry
                </button>
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="p-6 text-center text-[13px] text-[#93A1B0]">
                {conversations.length === 0
                  ? "No conversations yet. Start a new chat or connect a WhatsApp account."
                  : "No conversations match your current filters."}
              </div>
            ) : (
              <>
                {filteredConversations.slice(0, visibleLimit).map((conv) => {
                  const isSelected = conv.id === selectedId;
                  const assigneeName = teamUsers.find(
                    (u) => u.id === conv.assignedUserId,
                  )?.name;
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => selectConversation(conv)}
                      className={`w-full text-left px-3.5 py-3 flex items-start gap-3 transition cursor-pointer ${
                        isSelected
                          ? "bg-[#111820] border-l-2 border-[#1FD19A]"
                          : "hover:bg-[#111820]/60"
                      }`}
                    >
                      <div className="w-9 h-9 rounded-full bg-[#16202A] border border-[#253240] text-[#EAF0F6] text-[12px] font-semibold flex items-center justify-center shrink-0">
                        {conv.initials}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-semibold text-[#EAF0F6] truncate">
                            {conv.name}
                          </span>
                          <span className="text-[11px] text-[#93A1B0] shrink-0">
                            {formatTime(conv.lastMessageAt)}
                          </span>
                        </div>
                        <p className="text-[12px] text-[#93A1B0] truncate mt-0.5">
                          {conv.lastMessage}
                        </p>
                        <div className="flex items-center justify-between gap-2 mt-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="px-1.5 py-0.5 rounded bg-[#16202A] text-[10px] text-[#93A1B0] truncate">
                              {conv.inboxStatus}
                            </span>
                            {assigneeName && (
                              <span className="text-[10px] text-[#93A1B0] truncate">
                                · {assigneeName}
                              </span>
                            )}
                          </div>
                          {conv.unread > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#1FD19A] text-[#04241A] text-[10px] font-bold shrink-0">
                              {conv.unread}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
                {filteredConversations.length > visibleLimit && (
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((v) => v + 40)}
                    className="w-full py-2.5 text-[12px] text-[#1FD19A] hover:bg-[#111820] cursor-pointer"
                  >
                    Load more conversations
                  </button>
                )}
              </>
            )}
          </div>
        </aside>

        {/* Column 2: Chat Window (flexible) */}
        <section
          className={`${
            !mobileShowChat ? "hidden md:flex" : "flex"
          } flex-1 min-w-0 flex-col bg-[#0A0F14] overflow-hidden relative`}
        >
          {!activeConv ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-[#93A1B0]">
              <p className="text-[14px] text-[#EAF0F6] font-medium">
                Select a conversation
              </p>
              <p className="text-[12px] mt-1">
                Choose a thread from the left or start a new WhatsApp chat.
              </p>
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <div className="px-4 py-3 bg-[#111820] border-b border-[#222D38] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    aria-label="Back to conversations"
                    onClick={() => setMobileShowChat(false)}
                    className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-[#344453] text-[#EAF0F6]"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="w-9 h-9 rounded-full bg-[#16202A] border border-[#253240] flex items-center justify-center text-[12px] font-semibold shrink-0">
                    {activeConv.initials}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-[14px] font-semibold text-[#EAF0F6] truncate">
                        {activeConv.name}
                      </h3>
                      <span className="px-2 py-0.5 rounded bg-[#16202A] border border-[#253240] text-[10px] text-[#93A1B0]">
                        {activeConv.accountName}
                      </span>
                    </div>
                    <p className="text-[12px] text-[#93A1B0] truncate">
                      {activeConv.resolvedPhone ||
                        (activeConv.isGroup ? "Group chat" : "Unknown number")}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      void handleAssign(
                        activeConv.assignedUserId === currentUser?.id
                          ? null
                          : currentUser?.id ?? null,
                      )
                    }
                    className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#16202A] border border-[#344453] hover:border-[#1FD19A] text-[12px] flex items-center gap-1 cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>
                      {activeConv.assignedUserId === currentUser?.id
                        ? "Release"
                        : "Claim"}
                    </span>
                  </button>
                  <select
                    aria-label="Assign conversation"
                    value={activeConv.assignedUserId ?? ""}
                    onChange={(e) => void handleAssign(e.target.value || null)}
                    className="min-h-[36px] px-2 py-1 rounded-lg bg-[#16202A] border border-[#344453] text-[12px]"
                  >
                    <option value="">Unassigned</option>
                    {teamUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      void handleStatusChange(
                        activeConv.inboxStatus === "Pending" ? "Open" : "Pending",
                      )
                    }
                    className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#16202A] border border-[#344453] text-[12px] text-[#F5A524] cursor-pointer"
                  >
                    {activeConv.inboxStatus === "Pending" ? "Reopen" : "Pending"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleStatusChange(
                        activeConv.inboxStatus === "Resolved" ? "Open" : "Resolved",
                      )
                    }
                    className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#1FD19A] text-[#04241A] text-[12px] font-semibold cursor-pointer"
                  >
                    {activeConv.inboxStatus === "Resolved" ? "Reopen" : "Resolve"}
                  </button>
                  <button
                    type="button"
                    aria-label="Toggle details panel"
                    onClick={() => {
                      if (window.innerWidth < 1180) {
                        setMobileDetailsOpen((v) => !v);
                      } else {
                        setShowDetails((v) => !v);
                      }
                    }}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#16202A] border border-[#344453] text-[#EAF0F6] cursor-pointer"
                  >
                    <PanelRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Disconnected banner */}
              {activeConv.accountStatus !== "CONNECTED" && (
                <div className="px-4 py-2 bg-[#332710] border-b border-[#6B5220] text-[12px] text-[#F5A524] flex items-center justify-between gap-2">
                  <span>
                    Account &ldquo;{activeConv.accountName}&rdquo; is disconnected.
                    WhatsApp sending is disabled.
                  </span>
                  <Link
                    href="/whatsapp"
                    className="font-semibold underline text-[#EAF0F6] shrink-0"
                  >
                    Go to Connection page
                  </Link>
                </div>
              )}

              {actionError && (
                <div className="px-4 py-2 bg-[#FF8A8F]/10 border-b border-[#FF8A8F]/30 text-[12px] text-[#FF8A8F] flex items-center justify-between">
                  <span>{actionError}</span>
                  <button
                    type="button"
                    onClick={() => setActionError(null)}
                    className="underline cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Messages */}
              <div
                ref={scrollContainerRef}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  if (el.scrollHeight - el.scrollTop - el.clientHeight < 80) {
                    setShowNewMessagesBtn(false);
                  }
                }}
                className="flex-1 overflow-y-auto p-4 space-y-3"
              >
                {activeConv.messages.length >= 20 && (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      disabled={loadingOlder}
                      onClick={() => void handleLoadOlder()}
                      className="px-3 py-1 rounded-full bg-[#111820] border border-[#222D38] text-[11px] text-[#93A1B0] hover:text-[#EAF0F6] cursor-pointer"
                    >
                      {loadingOlder ? "Loading..." : "Load older messages"}
                    </button>
                  </div>
                )}

                {activeConv.messages.length === 0 ? (
                  <p className="text-center text-[13px] text-[#93A1B0] py-8">
                    No messages yet.
                  </p>
                ) : (
                  activeConv.messages.map((msg, idx) => {
                    const prev = activeConv.messages[idx - 1];
                    const dateLabel = formatDateSeparator(msg.timestamp);
                    const prevLabel = prev
                      ? formatDateSeparator(prev.timestamp)
                      : null;
                    const showDate = dateLabel !== prevLabel;

                    return (
                      <div key={msg.id} className="space-y-3">
                        {showDate && (
                          <div className="flex justify-center my-2">
                            <span className="px-3 py-1 rounded-full bg-[#111820] border border-[#222D38] text-[11px] text-[#93A1B0]">
                              {dateLabel}
                            </span>
                          </div>
                        )}

                        {msg.kind === "note" ? (
                          <div className="mx-auto max-w-xl rounded-xl bg-[#332710] border border-[#6B5220] px-4 py-3 space-y-1">
                            <div className="flex items-center justify-between text-[11px] text-[#F5A524]">
                              <span className="flex items-center gap-1 font-semibold">
                                <Lock className="w-3 h-3" /> Private note (internal)
                              </span>
                              <span>
                                {msg.author} · {formatTime(msg.timestamp)}
                              </span>
                            </div>
                            <p className="text-[13px] text-[#EAF0F6] whitespace-pre-wrap">
                              {msg.text}
                            </p>
                          </div>
                        ) : msg.kind === "outgoing" ? (
                          <div className="flex justify-end group">
                            <div
                              onContextMenu={(e) => {
                                e.preventDefault();
                                setContextMenu({ msg, x: e.clientX, y: e.clientY });
                              }}
                              className="relative max-w-lg rounded-xl rounded-br-sm bg-[#0F3B30] border border-[#1B5646] px-3.5 py-2.5 space-y-1"
                            >
                              <button
                                type="button"
                                aria-label="Message options"
                                onClick={(e) => {
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  setContextMenu({ msg, x: rect.left, y: rect.bottom + 4 });
                                }}
                                className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition absolute top-1.5 right-1.5 p-0.5 rounded bg-black/30 text-[#EAF0F6] cursor-pointer"
                              >
                                <ChevronDown className="w-3.5 h-3.5" />
                              </button>
                              {msg.quotedContent && (
                                <div className="px-2.5 py-1 rounded bg-black/25 border-l-2 border-[#1FD19A] text-[11px] text-[#93A1B0]">
                                  {msg.quotedContent}
                                </div>
                              )}
                              {msg.mediaUrl && msg.type === "sticker" && (
                                <img
                                  src={resolveApiUrl(msg.mediaUrl)}
                                  crossOrigin="use-credentials"
                                  alt="Sticker"
                                  className="w-28 h-28 object-contain"
                                />
                              )}
                              {msg.mediaUrl && msg.type === "image" && (
                                <img
                                  src={resolveApiUrl(msg.mediaUrl)}
                                  crossOrigin="use-credentials"
                                  alt="Attachment"
                                  className="max-w-xs rounded-lg"
                                />
                              )}
                              {msg.mediaUrl && msg.type === "video" && (
                                <video
                                  src={resolveApiUrl(msg.mediaUrl)}
                                  crossOrigin="use-credentials"
                                  controls
                                  className="max-w-xs rounded-lg"
                                />
                              )}
                              {msg.mediaUrl &&
                                (msg.type === "audio" || msg.type === "voice") && (
                                  <audio
                                    src={resolveApiUrl(msg.mediaUrl)}
                                    crossOrigin="use-credentials"
                                    controls
                                    className="max-w-xs"
                                  />
                                )}
                              {msg.mediaUrl && msg.type === "document" && (
                                <a
                                  href={resolveApiUrl(msg.mediaUrl)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 text-[12px] text-[#1FD19A] underline"
                                >
                                  <FileText className="w-4 h-4" />
                                  <span>Download document</span>
                                </a>
                              )}
                              {!(msg.mediaUrl && msg.type === "sticker") && (
                                <p className="text-[13px] text-[#EAF0F6] whitespace-pre-wrap">
                                  {msg.text || "This message type is not supported yet"}
                                </p>
                              )}
                              <div className="flex items-center justify-end gap-1.5 text-[11px] text-[#93A1B0]">
                                {localReactions[msg.id] && (
                                  <span className="px-1.5 py-0.5 rounded-full bg-black/30 text-[12px]">
                                    {localReactions[msg.id]}
                                  </span>
                                )}
                                {msg.isEdited && <span>Edited</span>}
                                <span>{formatTime(msg.timestamp)}</span>
                                <MessageTicks status={msg.status} />
                                {msg.status === "failed" && (
                                  <button
                                    type="button"
                                    onClick={() => void handleSendMessage(msg.text)}
                                    className="text-[#FF8A8F] underline cursor-pointer"
                                  >
                                    Retry
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="flex justify-start group">
                            <div
                              onContextMenu={(e) => {
                                e.preventDefault();
                                setContextMenu({ msg, x: e.clientX, y: e.clientY });
                              }}
                              className="relative max-w-lg rounded-xl rounded-bl-sm bg-[#16202A] border border-[#253240] px-3.5 py-2.5 space-y-1"
                            >
                              <button
                                type="button"
                                aria-label="Message options"
                                onClick={(e) => {
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  setContextMenu({ msg, x: rect.left, y: rect.bottom + 4 });
                                }}
                                className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition absolute top-1.5 right-1.5 p-0.5 rounded bg-black/30 text-[#EAF0F6] cursor-pointer"
                              >
                                <ChevronDown className="w-3.5 h-3.5" />
                              </button>
                              {activeConv.isGroup && msg.senderName && (
                                <p className="text-[11px] font-semibold text-[#1FD19A]">
                                  {msg.senderName}
                                </p>
                              )}
                              {msg.quotedContent && (
                                <div className="px-2.5 py-1 rounded bg-black/25 border-l-2 border-[#1FD19A] text-[11px] text-[#93A1B0]">
                                  {msg.quotedContent}
                                </div>
                              )}
                              {msg.mediaUrl && msg.type === "sticker" && (
                                <img
                                  src={resolveApiUrl(msg.mediaUrl)}
                                  crossOrigin="use-credentials"
                                  alt="Sticker"
                                  className="w-28 h-28 object-contain"
                                />
                              )}
                              {msg.mediaUrl && msg.type === "image" && (
                                <img
                                  src={resolveApiUrl(msg.mediaUrl)}
                                  crossOrigin="use-credentials"
                                  alt="Attachment"
                                  className="max-w-xs rounded-lg"
                                />
                              )}
                              {msg.mediaUrl && msg.type === "video" && (
                                <video
                                  src={resolveApiUrl(msg.mediaUrl)}
                                  crossOrigin="use-credentials"
                                  controls
                                  className="max-w-xs rounded-lg"
                                />
                              )}
                              {msg.mediaUrl &&
                                (msg.type === "audio" || msg.type === "voice") && (
                                  <audio
                                    src={resolveApiUrl(msg.mediaUrl)}
                                    crossOrigin="use-credentials"
                                    controls
                                    className="max-w-xs"
                                  />
                                )}
                              {msg.mediaUrl && msg.type === "document" && (
                                <a
                                  href={resolveApiUrl(msg.mediaUrl)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 text-[12px] text-[#1FD19A] underline"
                                >
                                  <FileText className="w-4 h-4" />
                                  <span>Download document</span>
                                </a>
                              )}
                              {!(msg.mediaUrl && msg.type === "sticker") && (
                                <p className="text-[13px] text-[#EAF0F6] whitespace-pre-wrap">
                                  {msg.isDeleted
                                    ? "This message was deleted"
                                    : msg.text ||
                                      "This message type is not supported yet"}
                                </p>
                              )}
                              <div className="flex items-center justify-end gap-1.5 text-[11px] text-[#93A1B0]">
                                {localReactions[msg.id] && (
                                  <span className="px-1.5 py-0.5 rounded-full bg-black/30 text-[12px]">
                                    {localReactions[msg.id]}
                                  </span>
                                )}
                                {msg.isEdited && <span>Edited</span>}
                                <span>{formatTime(msg.timestamp)}</span>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {showNewMessagesBtn && (
                <button
                  type="button"
                  onClick={scrollToBottom}
                  className="absolute bottom-28 right-6 px-3 py-1.5 rounded-full bg-[#1FD19A] text-[#04241A] text-[12px] font-semibold shadow flex items-center gap-1 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" /> New messages
                </button>
              )}

              {/* Composer */}
              <div className="p-3 bg-[#111820] border-t border-[#222D38] space-y-2 relative">
                {replyingTo && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0A0F14] border-l-2 border-[#1FD19A] text-[12px]">
                    <div className="min-w-0">
                      <p className="text-[#1FD19A] font-medium text-[11px]">
                        Replying to {replyingTo.kind === "outgoing" ? "yourself" : activeConv.name}
                      </p>
                      <p className="text-[#93A1B0] truncate">{replyingTo.text}</p>
                    </div>
                    <button
                      type="button"
                      aria-label="Cancel reply"
                      onClick={() => setReplyingTo(null)}
                      className="text-[#93A1B0] hover:text-[#EAF0F6] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                {showSavedMenu && savedReplies.length > 0 && (
                  <div className="absolute bottom-full left-3 right-3 mb-2 rounded-xl bg-[#111820] border border-[#222D38] p-2 space-y-1 shadow-lg max-h-48 overflow-y-auto">
                    {savedReplies.map((sr) => (
                      <button
                        key={sr.id}
                        type="button"
                        onClick={() => {
                          setDraft(sr.content);
                          setShowSavedMenu(false);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#16202A] text-[12px] flex items-center justify-between cursor-pointer"
                      >
                        <span className="font-semibold text-[#EAF0F6]">
                          {sr.title}
                        </span>
                        <span className="text-[#1FD19A]">{sr.shortcut}</span>
                      </button>
                    ))}
                  </div>
                )}

                {pendingFile && (
                  <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#0A0F14] border border-[#344453] text-[12px]">
                    <div className="flex items-center gap-2 min-w-0">
                      {pendingFile.previewUrl ? (
                        <img
                          src={pendingFile.previewUrl}
                          alt="Preview"
                          className="w-9 h-9 rounded object-cover"
                        />
                      ) : (
                        <FileText className="w-4 h-4 text-[#1FD19A]" />
                      )}
                      <span className="truncate">{pendingFile.file.name}</span>
                      {pendingFile.progress > 0 && (
                        <span className="text-[#1FD19A]">
                          {pendingFile.progress}%
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (pendingFile.previewUrl) {
                          URL.revokeObjectURL(pendingFile.previewUrl);
                        }
                        setPendingFile(null);
                      }}
                      className="text-[#93A1B0] hover:text-[#FF8A8F] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsPrivateNote(false)}
                      className={`px-2.5 py-1 rounded-md cursor-pointer ${
                        !isPrivateNote
                          ? "bg-[#1FD19A] text-[#04241A] font-semibold"
                          : "text-[#93A1B0] hover:text-[#EAF0F6]"
                      }`}
                    >
                      Reply
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPrivateNote(true)}
                      className={`px-2.5 py-1 rounded-md flex items-center gap-1 cursor-pointer ${
                        isPrivateNote
                          ? "bg-[#F5A524] text-[#04241A] font-semibold"
                          : "text-[#93A1B0] hover:text-[#EAF0F6]"
                      }`}
                    >
                      <Lock className="w-3 h-3" /> Private note
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSavedModal(true)}
                    className="text-[#93A1B0] hover:text-[#EAF0F6] cursor-pointer"
                  >
                    Saved replies (/)
                  </button>
                </div>

                <div className="flex items-end gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                  <button
                    type="button"
                    aria-label="Attach file"
                    disabled={isPrivateNote || activeConv.accountStatus !== "CONNECTED"}
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-lg border border-[#344453] text-[#93A1B0] hover:text-[#EAF0F6] disabled:opacity-40 cursor-pointer"
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>
                  <div className="relative">
                    <button
                      type="button"
                      aria-label="Insert emoji"
                      onClick={() => setShowEmoji((v) => !v)}
                      className="min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-lg border border-[#344453] text-[#93A1B0] hover:text-[#EAF0F6] cursor-pointer"
                    >
                      <Smile className="w-4 h-4" />
                    </button>
                    {showEmoji && (
                      <div className="absolute bottom-full left-0 mb-2 p-2 rounded-xl bg-[#111820] border border-[#222D38] flex gap-1 shadow-lg z-20">
                        {EMOJIS.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => {
                              setDraft(`${draft}${em}`);
                              setShowEmoji(false);
                            }}
                            className="p-1 hover:bg-[#16202A] rounded cursor-pointer"
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={recording ? "Stop recording" : "Record voice note"}
                    disabled={isPrivateNote || activeConv.accountStatus !== "CONNECTED"}
                    onClick={() => void handleToggleVoiceRecord()}
                    className={`min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-lg border disabled:opacity-40 cursor-pointer ${
                      recording
                        ? "border-[#FF8A8F] text-[#FF8A8F]"
                        : "border-[#344453] text-[#93A1B0] hover:text-[#EAF0F6]"
                    }`}
                  >
                    {recording ? (
                      <Square className="w-4 h-4" />
                    ) : (
                      <Mic className="w-4 h-4" />
                    )}
                  </button>
                  <textarea
                    rows={1}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={handleComposerKeyDown}
                    disabled={
                      !isPrivateNote && activeConv.accountStatus !== "CONNECTED"
                    }
                    placeholder={
                      isPrivateNote
                        ? "Write an internal private note (never sent to WhatsApp)..."
                        : "Type a message (Enter to send, Shift+Enter for newline, / for saved replies)..."
                    }
                    className="flex-1 min-h-[44px] sm:min-h-[38px] max-h-32 px-3 py-2 rounded-lg bg-[#0A0F14] border border-[#344453] text-[13px] text-[#EAF0F6] placeholder:text-[#93A1B0] focus:outline-none focus:border-[#1FD19A] resize-none"
                  />
                  <button
                    type="button"
                    disabled={
                      sending ||
                      (!draft.trim() && !pendingFile) ||
                      (!isPrivateNote && activeConv.accountStatus !== "CONNECTED")
                    }
                    onClick={() => void handleSendMessage()}
                    className={`min-h-[44px] sm:min-h-[38px] px-4 rounded-lg text-[13px] font-semibold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer ${
                      isPrivateNote
                        ? "bg-[#F5A524] text-[#04241A]"
                        : "bg-[#1FD19A] text-[#04241A]"
                    }`}
                  >
                    {sending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>{isPrivateNote ? "Save note" : "Send"}</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </section>

        {/* Column 3: Details Panel (280px >= 1180px) */}
        {showDetails && activeConv && (
          <aside className="hidden min-[1180px]:flex w-[280px] shrink-0 flex-col bg-[#111820] border-l border-[#222D38] overflow-hidden">
            {detailsBody}
          </aside>
        )}

        {/* Drawer below 1180px */}
        {mobileDetailsOpen && activeConv && (
          <div className="min-[1180px]:hidden fixed inset-0 z-50 bg-black/60 flex justify-end">
            <div className="w-[300px] max-w-full h-full bg-[#111820] border-l border-[#222D38] flex flex-col">
              <div className="px-4 py-3 border-b border-[#222D38] flex items-center justify-between">
                <span className="text-[14px] font-semibold flex items-center gap-1.5">
                  <Info className="w-4 h-4 text-[#1FD19A]" /> Conversation details
                </span>
                <button
                  type="button"
                  aria-label="Close details"
                  onClick={() => setMobileDetailsOpen(false)}
                  className="p-1 text-[#93A1B0] hover:text-[#EAF0F6] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {detailsBody}
            </div>
          </div>
        )}
      </div>

      {/* New Chat Modal */}
      {showNewChat && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleStartNewChat}
            className="w-full max-w-md rounded-xl bg-[#111820] border border-[#222D38] p-6 space-y-4"
          >
            <h3 className="text-[15px] font-semibold">Start new WhatsApp chat</h3>
            <label className="block text-[12px]">
              <span className="text-[#93A1B0]">WhatsApp account</span>
              <select
                value={newChatAccountId}
                onChange={(e) => setNewChatAccountId(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg bg-[#0A0F14] border border-[#344453]"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.status})
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[12px]">
              <span className="text-[#93A1B0]">Phone number or CRM contact</span>
              <input
                type="text"
                value={newChatRecipient}
                onChange={(e) => setNewChatRecipient(e.target.value)}
                list="crm-contact-phones"
                placeholder="94771234567"
                className="mt-1 w-full px-3 py-2 rounded-lg bg-[#0A0F14] border border-[#344453]"
              />
              <datalist id="crm-contact-phones">
                {contacts.map((c) => (
                  <option key={c.id} value={c.phone}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </datalist>
            </label>
            <label className="block text-[12px]">
              <span className="text-[#93A1B0]">First message</span>
              <textarea
                rows={3}
                value={newChatMessage}
                onChange={(e) => setNewChatMessage(e.target.value)}
                placeholder="Hello..."
                className="mt-1 w-full px-3 py-2 rounded-lg bg-[#0A0F14] border border-[#344453]"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewChat(false)}
                className="px-4 py-2 rounded-lg border border-[#344453] text-[13px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sending}
                className="px-4 py-2 rounded-lg bg-[#1FD19A] text-[#04241A] text-[13px] font-semibold cursor-pointer"
              >
                {sending ? "Sending..." : "Send"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Saved Replies Modal */}
      {showSavedModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg rounded-xl bg-[#111820] border border-[#222D38] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-semibold">Saved replies</h3>
              <button
                type="button"
                onClick={() => setShowSavedModal(false)}
                className="text-[#93A1B0] hover:text-[#EAF0F6] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {savedReplies.map((sr) => (
                <div
                  key={sr.id}
                  className="p-2.5 rounded-lg bg-[#0A0F14] border border-[#222D38] flex items-start justify-between gap-2 text-[12px]"
                >
                  <div>
                    <p className="font-semibold">
                      {sr.title}{" "}
                      <span className="text-[#1FD19A]">{sr.shortcut}</span>
                    </p>
                    <p className="text-[#93A1B0] mt-0.5">{sr.content}</p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${sr.title}`}
                    onClick={() => void handleDeleteSavedReply(sr.id)}
                    className="text-[#93A1B0] hover:text-[#FF8A8F] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <form onSubmit={handleSaveReply} className="space-y-2 border-t border-[#222D38] pt-3">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newReplyTitle}
                  onChange={(e) => setNewReplyTitle(e.target.value)}
                  placeholder="Title"
                  className="px-2.5 py-1.5 rounded-lg bg-[#0A0F14] border border-[#344453] text-[12px]"
                />
                <input
                  type="text"
                  value={newReplyShortcut}
                  onChange={(e) => setNewReplyShortcut(e.target.value)}
                  placeholder="/shortcut"
                  className="px-2.5 py-1.5 rounded-lg bg-[#0A0F14] border border-[#344453] text-[12px]"
                />
              </div>
              <textarea
                rows={2}
                value={newReplyContent}
                onChange={(e) => setNewReplyContent(e.target.value)}
                placeholder="Reply message..."
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#0A0F14] border border-[#344453] text-[12px]"
              />
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[#1FD19A] text-[#04241A] text-[12px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add saved reply
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Message Context Menu */}
      {contextMenu && activeConv && (
        <div
          className="fixed inset-0 z-50"
          onClick={() => setContextMenu(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              left: Math.min(contextMenu.x, typeof window !== "undefined" ? window.innerWidth - 230 : contextMenu.x),
              top: Math.min(contextMenu.y, typeof window !== "undefined" ? window.innerHeight - 360 : contextMenu.y),
            }}
            className="fixed w-56 rounded-xl bg-[#16202A] border border-[#253240] shadow-2xl p-1.5 text-[12px] text-[#EAF0F6] space-y-1"
          >
            {/* Quick Emoji Reaction Bar */}
            <div className="flex items-center justify-between px-1.5 py-1 border-b border-white/[0.06]">
              {["👌", "👍", "❤️", "😂", "😮", "😢"].map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => {
                    const target = contextMenu.msg;
                    setContextMenu(null);
                    setLocalReactions((prev) => ({ ...prev, [target.id]: em }));
                    if (activeConv.chatDbId) {
                      void apiRequest(
                        `/api/whatsapp/chats/${activeConv.chatDbId}/messages/${encodeURIComponent(
                          target.messageId || target.id,
                        )}/react`,
                        {
                          method: "POST",
                          body: JSON.stringify({
                            emoji: em,
                            fromMe: target.kind === "outgoing",
                          }),
                        },
                      ).catch(() => undefined);
                    }
                  }}
                  className="w-7 h-7 rounded-full hover:bg-white/[0.08] flex items-center justify-center text-[15px] cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setReplyingTo(contextMenu.msg);
                setContextMenu(null);
              }}
              className="w-full px-2.5 py-1.5 rounded-lg hover:bg-white/[0.06] flex items-center gap-2.5 cursor-pointer"
            >
              <Reply className="w-3.5 h-3.5 text-[#93A1B0]" />
              <span>Reply</span>
            </button>

            {contextMenu.msg.mediaUrl && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setViewerMedia({
                      url: resolveApiUrl(contextMenu.msg.mediaUrl!),
                      type: contextMenu.msg.type,
                    });
                    setContextMenu(null);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg hover:bg-white/[0.06] flex items-center gap-2.5 cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-[#93A1B0]" />
                  <span>Open in viewer</span>
                </button>
                <a
                  href={resolveApiUrl(contextMenu.msg.mediaUrl)}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setContextMenu(null)}
                  className="w-full px-2.5 py-1.5 rounded-lg hover:bg-white/[0.06] flex items-center gap-2.5 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#93A1B0]" />
                  <span>Open file</span>
                </a>
                <a
                  href={resolveApiUrl(contextMenu.msg.mediaUrl)}
                  download
                  onClick={() => setContextMenu(null)}
                  className="w-full px-2.5 py-1.5 rounded-lg hover:bg-white/[0.06] flex items-center gap-2.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#93A1B0]" />
                  <span>Save as...</span>
                </a>
              </>
            )}

            {contextMenu.msg.kind === "outgoing" && !contextMenu.msg.isDeleted && (
              <button
                type="button"
                onClick={() => {
                  const target = contextMenu.msg;
                  setContextMenu(null);
                  if (!activeConv.chatDbId) return;
                  void apiRequest(
                    `/api/whatsapp/chats/${activeConv.chatDbId}/messages/${encodeURIComponent(
                      target.messageId || target.id,
                    )}`,
                    {
                      method: "DELETE",
                      body: JSON.stringify({ scope: "everyone", fromMe: true }),
                    },
                  )
                    .then(() => {
                      setConversations((prev) =>
                        prev.map((c) =>
                          c.id === activeConv.id
                            ? {
                                ...c,
                                messages: c.messages.map((m) =>
                                  m.id === target.id
                                    ? {
                                        ...m,
                                        isDeleted: true,
                                        text: "This message was deleted",
                                      }
                                    : m,
                                ),
                              }
                            : c,
                        ),
                      );
                    })
                    .catch(() => undefined);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg hover:bg-white/[0.06] text-[#FF8A8F] flex items-center gap-2.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete for everyone</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                const target = contextMenu.msg;
                setContextMenu(null);
                setConversations((prev) =>
                  prev.map((c) =>
                    c.id === activeConv.id
                      ? {
                          ...c,
                          messages: c.messages.filter((m) => m.id !== target.id),
                        }
                      : c,
                  ),
                );
                if (activeConv.chatDbId) {
                  void apiRequest(
                    `/api/whatsapp/chats/${activeConv.chatDbId}/messages/${encodeURIComponent(
                      target.messageId || target.id,
                    )}`,
                    {
                      method: "DELETE",
                      body: JSON.stringify({
                        scope: "me",
                        fromMe: target.kind === "outgoing",
                      }),
                    },
                  ).catch(() => undefined);
                }
              }}
              className="w-full px-2.5 py-1.5 rounded-lg hover:bg-white/[0.06] flex items-center gap-2.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5 text-[#93A1B0]" />
              <span>Delete for me</span>
            </button>

            <div className="border-t border-white/[0.06] pt-1 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setInfoMessage(contextMenu.msg);
                  setContextMenu(null);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg hover:bg-white/[0.06] flex items-center gap-2.5 cursor-pointer"
              >
                <Info className="w-3.5 h-3.5 text-[#93A1B0]" />
                <span>Message info</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setContextMenu(null);
                  void handleLoadOlder();
                }}
                className="w-full px-2.5 py-1.5 rounded-lg hover:bg-white/[0.06] flex items-center gap-2.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#93A1B0]" />
                <span>Reload earlier messages</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(contextMenu.msg.text || "");
                  setContextMenu(null);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg hover:bg-white/[0.06] flex items-center gap-2.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[#93A1B0]" />
                <span>Copy message</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(
                    contextMenu.msg.messageId || contextMenu.msg.id,
                  );
                  setContextMenu(null);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg hover:bg-white/[0.06] flex items-center gap-2.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[#93A1B0]" />
                <span>Copy message ID</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Media Viewer Lightbox */}
      {viewerMedia && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setViewerMedia(null)}
        >
          <button
            type="button"
            aria-label="Close viewer"
            onClick={() => setViewerMedia(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <div onClick={(e) => e.stopPropagation()} className="max-w-4xl max-h-[85vh]">
            {viewerMedia.type === "video" ? (
              <video
                src={viewerMedia.url}
                crossOrigin="use-credentials"
                controls
                autoPlay
                className="max-h-[85vh] rounded-xl"
              />
            ) : (
              <img
                src={viewerMedia.url}
                crossOrigin="use-credentials"
                alt="Media preview"
                className="max-h-[85vh] rounded-xl object-contain"
              />
            )}
          </div>
        </div>
      )}

      {/* Message Info Modal */}
      {infoMessage && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setInfoMessage(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-xl bg-[#111820] border border-[#222D38] p-5 space-y-3 text-[12px]"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-semibold">Message info</h3>
              <button
                type="button"
                onClick={() => setInfoMessage(null)}
                className="text-[#93A1B0] hover:text-[#EAF0F6] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5 text-[#93A1B0]">
              <p>
                <span className="text-[#EAF0F6]">Direction:</span>{" "}
                {infoMessage.kind}
              </p>
              <p>
                <span className="text-[#EAF0F6]">Status:</span>{" "}
                {infoMessage.status || "received"}
              </p>
              <p>
                <span className="text-[#EAF0F6]">Time:</span>{" "}
                {new Date(infoMessage.timestamp).toLocaleString()}
              </p>
              <p className="break-all">
                <span className="text-[#EAF0F6]">Message ID:</span>{" "}
                {infoMessage.messageId || infoMessage.id}
              </p>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
