"use client";

import * as React from "react";
import { apiRequest, resolveApiUrl } from "@/lib/api";
import { useWhatsAppRealtime } from "@/hooks/useWhatsAppRealtime";
import {
  APPROVED_TEMPLATES,
  MOCK_CONVERSATIONS,
  TEAM_ASSIGNEES,
  normalizePhoneForMatch,
  type ApprovedTemplate,
  type ContactProfile,
  type Conversation,
  type ConversationStatus,
  type CustomFieldItem,
  type DeliveryState,
  type FollowUpDue,
  type FollowUpItem,
  type InboxMessage,
  type TaskItem,
} from "@/lib/inbox-data";

export interface WhatsAppAccountSummary {
  id: string;
  name: string;
  phoneNumber: string | null;
  status: string;
}

interface RawChat {
  id: string;
  accountId: string;
  remoteJid: string;
  contactId?: string | null;
  chatName?: string | null;
  resolvedPhone?: string | null;
  lastMessage?: string | null;
  lastMessageAt?: string | null;
  unreadCount?: number;
  assignedUserId?: string | null;
  status?: string | null;
  labels?: string[] | null;
}

interface RawCrmContact {
  id: string;
  name: string;
  phone: string;
  email?: string;
  company?: string;
  tags?: string[];
  agent?: string;
  leadStatus?: string;
  contractValue?: string;
}

interface RawCrmLead {
  id: string;
  title: string;
  company: string;
  stage: string;
  value: string;
  owner: string;
  tag?: string;
}

interface RawCrmTask {
  id: string;
  title: string;
  customer: string;
  relatedLead?: string;
  dueDate: string;
  completed: boolean;
}

interface RawTeamUser {
  id: string;
  name?: string;
  fullName?: string;
  email?: string;
}

interface RawAuditLog {
  id: string;
  title: string;
  meta: string;
  badge: string;
}

function encodeChatLabels(
  tags: string[],
  team: string | null,
  customFields: CustomFieldItem[],
): string[] {
  const cleanTags = tags.filter(
    (t) => !t.startsWith("team:") && !t.startsWith("cf:"),
  );
  const out = [...cleanTags];
  if (team) out.push(`team:${team}`);
  for (const cf of customFields) {
    out.push(`cf:${cf.key}=${cf.value}`);
  }
  return out;
}

function parseChatLabels(rawLabels: string[] | null | undefined): {
  tags: string[];
  team: string | null;
  customFields: CustomFieldItem[];
} {
  const tags: string[] = [];
  let team: string | null = null;
  const customFields: CustomFieldItem[] = [];
  for (const item of rawLabels ?? []) {
    if (item.startsWith("team:")) {
      const val = item.slice(5).trim();
      if (val) team = val;
    } else if (item.startsWith("cf:")) {
      const rest = item.slice(3);
      const eq = rest.indexOf("=");
      if (eq > 0) {
        customFields.push({
          key: rest.slice(0, eq),
          value: rest.slice(eq + 1),
        });
      }
    } else {
      tags.push(item);
    }
  }
  return { tags, team, customFields };
}

function mapLeadStatusToStage(
  raw?: string | null,
): ContactProfile["stage"] {
  const s = (raw ?? "").toLowerCase();
  if (s === "qualified") return "Qualified";
  if (s === "negotiation") return "Negotiation";
  if (s === "contacted") return "Contacted";
  if (s === "won") return "Won";
  if (s === "lost") return "Lost";
  return "New";
}

function mapStageToLeadStatus(
  stage?: ContactProfile["stage"],
): "New Lead" | "Contacted" | "Qualified" | "Negotiation" {
  if (stage === "Qualified") return "Qualified";
  if (stage === "Negotiation") return "Negotiation";
  if (stage === "Contacted") return "Contacted";
  return "New Lead";
}

interface RawMessage {
  id: string;
  accountId: string;
  remoteJid: string;
  messageId?: string;
  direction: "inbound" | "outbound";
  messageType?: InboxMessage["messageType"];
  content: string;
  mediaUrl?: string | null;
  status?: string;
  timestamp: string;
  sentAt?: string | null;
  deliveredAt?: string | null;
  readAt?: string | null;
  statusUpdatedAt?: string | null;
  quotedContent?: string | null;
  isDeleted?: boolean;
  isEdited?: boolean;
}

interface RawNote {
  id: string;
  body: string;
  createdByUserId?: string;
  createdAt: string;
}

function mapStatus(raw?: string | null): ConversationStatus {
  const s = (raw ?? "open").toLowerCase();
  if (s === "pending") return "pending";
  if (s === "resolved" || s === "closed" || s === "archived") return "resolved";
  return "open";
}

function mapDeliveryState(raw?: string): DeliveryState {
  const s = (raw ?? "sent").toLowerCase();
  if (s === "pending" || s === "queued") return "Pending";
  if (s === "read") return "Read";
  if (s === "delivered") return "Delivered";
  if (s === "failed") return "Failed";
  return "Sent";
}

function makeActivity(summary: string, actor = "MBM Afrij") {
  return {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    summary,
    actor,
    timestamp: new Date().toISOString(),
  };
}

export function useInboxStore(options?: {
  currentUser?: string;
  useMockFallback?: boolean;
}) {
  const currentUser = options?.currentUser ?? "MBM Afrij";
  const useMockFallback = options?.useMockFallback ?? true;

  const [accounts, setAccounts] = React.useState<WhatsAppAccountSummary[]>([]);
  const [selectedAccountId, setSelectedAccountId] =
    React.useState<string>("all");
  const [conversations, setConversations] = React.useState<Conversation[]>([]);
  const [teamUsers, setTeamUsers] = React.useState<
    Array<{ id: string; name: string }>
  >([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [isLiveMode, setIsLiveMode] = React.useState(false);

  const loadInbox = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [accRes, contactsRes, leadsRes, tasksRes, usersRes, auditRes] =
        await Promise.all([
          apiRequest<{ data: WhatsAppAccountSummary[] }>(
            "/api/whatsapp/accounts",
          ),
          apiRequest<{ items?: RawCrmContact[]; data?: RawCrmContact[] }>(
            "/api/v1/contacts?limit=500",
          ).catch(() => ({
            items: [] as RawCrmContact[],
            data: [] as RawCrmContact[],
          })),
          apiRequest<{ items?: RawCrmLead[]; data?: RawCrmLead[] }>(
            "/api/v1/leads",
          ).catch(() => ({
            items: [] as RawCrmLead[],
            data: [] as RawCrmLead[],
          })),
          apiRequest<{ items?: RawCrmTask[]; data?: RawCrmTask[] }>(
            "/api/v1/tasks?limit=500",
          ).catch(() => ({
            items: [] as RawCrmTask[],
            data: [] as RawCrmTask[],
          })),
          apiRequest<{ users?: RawTeamUser[]; data?: RawTeamUser[] }>(
            "/api/v1/users",
          ).catch(() => ({
            users: [] as RawTeamUser[],
            data: [] as RawTeamUser[],
          })),
          apiRequest<{ items?: RawAuditLog[]; data?: RawAuditLog[] }>(
            "/api/v1/audit-logs?limit=50",
          ).catch(() => ({
            items: [] as RawAuditLog[],
            data: [] as RawAuditLog[],
          })),
        ]);
      const accountList = accRes.data ?? [];
      const crmContacts = contactsRes.items ?? contactsRes.data ?? [];
      const crmLeads = leadsRes.items ?? leadsRes.data ?? [];
      const crmTasks = tasksRes.items ?? tasksRes.data ?? [];
      const rawUsers = usersRes.users ?? usersRes.data ?? [];
      const resolvedUsers = rawUsers
        .map((u) => ({
          id: u.id,
          name: (u.name || u.fullName || u.email || "").trim(),
        }))
        .filter((u) => u.name.length > 0);
      setTeamUsers(resolvedUsers);
      const crmAudits = auditRes.items ?? auditRes.data ?? [];
      setAccounts(accountList);

      if (accountList.length === 0) {
        setConversations(useMockFallback ? MOCK_CONVERSATIONS : []);
        setIsLiveMode(false);
        return;
      }

      const loadedConvs: Conversation[] = [];
      for (const account of accountList) {
        const isConnected = account.status === "CONNECTED";
        const [chatsRes, msgsRes] = await Promise.all([
          apiRequest<{ data: RawChat[] }>(
            `/api/whatsapp/accounts/${account.id}/chats`,
          ).catch(() => ({ data: [] as RawChat[] })),
          apiRequest<{ data: RawMessage[] }>(
            `/api/whatsapp/accounts/${account.id}/messages`,
          ).catch(() => ({ data: [] as RawMessage[] })),
        ]);

        const messagesByJid = new Map<string, InboxMessage[]>();
        const messagesByPhone = new Map<string, InboxMessage[]>();
        const seenMsgKeys = new Set<string>();
        for (const msg of msgsRes.data ?? []) {
          const dedupKey = `${msg.remoteJid}:${msg.id}`;
          if (seenMsgKeys.has(dedupKey)) continue;
          seenMsgKeys.add(dedupKey);
          const mappedMsg: InboxMessage = {
            id: msg.id,
            ...(msg.messageId ? { messageId: msg.messageId } : {}),
            direction: msg.direction === "inbound" ? "in" : "out",
            body: msg.content,
            timestamp: msg.timestamp,
            ...(msg.direction === "outbound"
              ? {
                  deliveryState: mapDeliveryState(msg.status),
                  ...(msg.sentAt ? { sentAt: msg.sentAt } : {}),
                  ...(msg.deliveredAt ? { deliveredAt: msg.deliveredAt } : {}),
                  ...(msg.readAt ? { readAt: msg.readAt } : {}),
                  ...(msg.statusUpdatedAt
                    ? { statusUpdatedAt: msg.statusUpdatedAt }
                    : {}),
                }
              : {}),
            ...(msg.messageType ? { messageType: msg.messageType } : {}),
            ...(msg.mediaUrl
              ? { mediaUrl: resolveApiUrl(msg.mediaUrl) }
              : {}),
            ...(msg.quotedContent ? { quotedContent: msg.quotedContent } : {}),
            ...(msg.isDeleted ? { isDeleted: true } : {}),
            ...(msg.isEdited ? { isEdited: true } : {}),
          };
          const list = messagesByJid.get(msg.remoteJid) ?? [];
          list.push(mappedMsg);
          messagesByJid.set(msg.remoteJid, list);

          if (!msg.remoteJid.endsWith("@g.us")) {
            const normPhone = normalizePhoneForMatch(
              msg.remoteJid.replace(/@(s\.whatsapp\.net|lid)$/, ""),
            );
            if (normPhone.length >= 7) {
              const phoneList = messagesByPhone.get(normPhone) ?? [];
              phoneList.push(mappedMsg);
              messagesByPhone.set(normPhone, phoneList);
            }
          }
        }

        for (const chat of chatsRes.data ?? []) {
          const notesRes = await apiRequest<{ data: RawNote[] }>(
            `/api/whatsapp/chats/${chat.id}/notes`,
          ).catch(() => ({ data: [] as RawNote[] }));

          const noteMsgs: InboxMessage[] = (notesRes.data ?? []).map((n) => ({
            id: n.id,
            direction: "note",
            body: n.body,
            timestamp: n.createdAt,
            author: currentUser,
          }));

          const displayPhone =
            chat.resolvedPhone ||
            chat.remoteJid.replace(/@(s\.whatsapp\.net|lid)$/, "");
          const normalizedChatPhone = normalizePhoneForMatch(displayPhone);

          const matchedContact =
            (chat.contactId
              ? crmContacts.find((c) => c.id === chat.contactId)
              : undefined) ??
            (normalizedChatPhone.length >= 7
              ? crmContacts.find(
                  (c) => normalizePhoneForMatch(c.phone) === normalizedChatPhone,
                )
              : undefined);

          const rawThreadMsgs =
            messagesByJid.get(chat.remoteJid) ??
            (normalizedChatPhone.length >= 7
              ? messagesByPhone.get(normalizedChatPhone)
              : undefined) ??
            [];

          const threadMsgs = [...rawThreadMsgs, ...noteMsgs].sort((a, b) =>
            a.timestamp.localeCompare(b.timestamp),
          );

          const displayName =
            matchedContact?.name?.trim() || chat.chatName?.trim() || displayPhone;

          const matchedLead = crmLeads.find((l) => {
            const cName = displayName.toLowerCase();
            const cComp = (matchedContact?.company ?? "").toLowerCase();
            const lTitle = l.title.toLowerCase();
            const lComp = l.company.toLowerCase();
            return (
              (cComp && lComp === cComp) ||
              lComp === cName ||
              lTitle.includes(cName)
            );
          });

          const parsedLabels = parseChatLabels(chat.labels);
          const resolvedAssignee = chat.assignedUserId
            ? (resolvedUsers.find((u) => u.id === chat.assignedUserId)?.name ??
              currentUser)
            : null;

          const convFollowUps: FollowUpItem[] = [];
          const convTasks: TaskItem[] = [];
          for (const t of crmTasks) {
            const cust = t.customer.toLowerCase();
            if (
              cust !== displayName.toLowerCase() &&
              t.relatedLead !== matchedLead?.title &&
              t.relatedLead !== chat.id
            ) {
              continue;
            }
            if (t.title.startsWith("[Follow-up] ")) {
              const dueNorm: FollowUpDue =
                t.dueDate === "Tomorrow"
                  ? "Tomorrow"
                  : t.dueDate === "This week"
                    ? "This week"
                    : "Today";
              convFollowUps.push({
                id: t.id,
                text: t.title.slice("[Follow-up] ".length),
                due: dueNorm,
                done: t.completed,
                createdAt: new Date().toISOString(),
              });
            } else {
              convTasks.push({
                id: t.id,
                title: t.title,
                due: t.dueDate || "Upcoming",
                done: t.completed,
              });
            }
          }

          const matchingAudits = crmAudits
            .filter(
              (a) =>
                a.title.toLowerCase().includes(displayName.toLowerCase()) ||
                a.meta.includes(chat.id),
            )
            .slice(0, 6)
            .map((a) => ({
              id: a.id,
              summary: a.title,
              actor: a.badge || "CRM",
              timestamp: chat.lastMessageAt ?? new Date().toISOString(),
            }));

          const leadRecordTitle = matchedLead
            ? matchedLead.title
            : matchedContact
              ? `CRM-${matchedContact.id.slice(0, 6).toUpperCase()}`
              : `WA-${chat.id.slice(0, 6).toUpperCase()}`;

          loadedConvs.push({
            id: chat.id,
            accountId: account.id,
            accountLabel: account.name,
            remoteJid: chat.remoteJid,
            contact: {
              id: matchedContact?.id ?? `ct-${chat.id}`,
              name: displayName,
              phone:
                matchedContact?.phone ||
                (displayPhone.startsWith("+")
                  ? displayPhone
                  : `+${displayPhone}`),
              email: matchedContact?.email ?? "",
              company: matchedContact?.company ?? matchedLead?.company ?? "",
              stage: mapLeadStatusToStage(
                matchedLead?.stage ?? matchedContact?.leadStatus,
              ),
              linkedLeadId: matchedLead?.id ?? null,
              leadRecord: leadRecordTitle,
              leadSource: "WhatsApp inbound",
              leadValue:
                matchedLead?.value || matchedContact?.contractValue || "",
              leadOwner:
                matchedLead?.owner ||
                (matchedContact?.agent && matchedContact.agent !== "Unassigned"
                  ? matchedContact.agent
                  : "") ||
                resolvedAssignee ||
                currentUser,
              tags: Array.from(
                new Set([
                  ...(matchedContact?.tags ?? []),
                  ...parsedLabels.tags,
                ]),
              ),
              segments: [],
              customFields: parsedLabels.customFields,
            },
            status: mapStatus(chat.status),
            assignee: resolvedAssignee,
            team: parsedLabels.team,
            unreadCount: chat.unreadCount ?? 0,
            // Connected Baileys accounts keep the session open for free-form replies.
            sessionWindow: isConnected
              ? { open: true, hoursLeft: 24, minutesLeft: 0 }
              : {
                  open: false,
                  hoursLeft: 0,
                  minutesLeft: 0,
                  templateOnly: true,
                },
            draft: "",
            messages: threadMsgs,
            followUps: convFollowUps,
            tasks: convTasks,
            history: [],
            linkedRecords: [
              ...(matchedLead
                ? [
                    {
                      id: `rec-lead-${matchedLead.id}`,
                      type: "Lead" as const,
                      title: matchedLead.title,
                      href: "/pipeline",
                    },
                  ]
                : []),
              {
                id: `rec-wa-${chat.id}`,
                type: "Contact" as const,
                title: displayName,
                href: "/contacts",
              },
            ],
            activity: [
              ...matchingAudits,
              {
                id: `act-init-${chat.id}`,
                summary: "Conversation synced from WhatsApp",
                actor: "System",
                timestamp: chat.lastMessageAt ?? new Date().toISOString(),
              },
            ],
          });
        }
      }

      // Populate cross-account / previous conversation history by normalized phone or contactId
      for (const conv of loadedConvs) {
        const normPhone = normalizePhoneForMatch(conv.contact.phone);
        conv.history = loadedConvs
          .filter(
            (other) =>
              other.id !== conv.id &&
              ((normPhone.length >= 7 &&
                normalizePhoneForMatch(other.contact.phone) === normPhone) ||
                (!conv.contact.id.startsWith("ct-") &&
                  other.contact.id === conv.contact.id)),
          )
          .map((other) => {
            const last = other.messages[other.messages.length - 1];
            return {
              id: other.id,
              summary: `${other.accountLabel}: ${last?.body || "WhatsApp chat"}`,
              date: (last?.timestamp ?? new Date().toISOString()).slice(0, 10),
              status:
                other.status.charAt(0).toUpperCase() + other.status.slice(1),
            };
          });
      }

      if (loadedConvs.length === 0 && useMockFallback) {
        setConversations(MOCK_CONVERSATIONS);
        setIsLiveMode(false);
      } else {
        setConversations(loadedConvs);
        setIsLiveMode(true);
      }
    } catch {
      if (useMockFallback) {
        setConversations(MOCK_CONVERSATIONS);
        setIsLiveMode(false);
      } else {
        setError("Failed to load conversations. Check your connection.");
      }
    } finally {
      setLoading(false);
    }
  }, [currentUser, useMockFallback]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      void loadInbox();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadInbox]);

  useWhatsAppRealtime({
    onMessage: ({ message: msg }) => {
      if (!msg?.remoteJid) return;
      setConversations((prev) =>
        prev.map((conv) => {
          if (msg.accountId && conv.accountId !== msg.accountId) return conv;
          const jidMatches = conv.remoteJid === msg.remoteJid;
          const phoneMatches =
            !jidMatches &&
            !conv.remoteJid.endsWith("@g.us") &&
            !msg.remoteJid.endsWith("@g.us") &&
            normalizePhoneForMatch(conv.contact.phone) !== "" &&
            normalizePhoneForMatch(conv.contact.phone) ===
              normalizePhoneForMatch(
                msg.remoteJid.replace(/@(s\.whatsapp\.net|lid)$/, ""),
              );
          if (!jidMatches && !phoneMatches) return conv;
          if (
            conv.messages.some(
              (m) =>
                m.id === msg.id ||
                (Boolean(msg.messageId) && m.messageId === msg.messageId),
            )
          ) {
            return conv;
          }

          // If an optimistic outbound message (tmp-*) is in flight, upgrade it in place
          // instead of appending a duplicate copy.
          if (msg.direction === "outbound") {
            const tmpIdx = conv.messages.findIndex(
              (m) =>
                m.id.startsWith("tmp-") &&
                m.direction === "out" &&
                m.body === (msg.content ?? ""),
            );
            if (tmpIdx !== -1) {
              return {
                ...conv,
                messages: conv.messages.map((m, i) =>
                  i === tmpIdx
                    ? {
                        ...m,
                        id: msg.id,
                        ...(msg.messageId ? { messageId: msg.messageId } : {}),
                        deliveryState: mapDeliveryState(msg.status),
                      }
                    : m,
                ),
              };
            }
          }

          const nextMsg: InboxMessage = {
            id: msg.id,
            ...(msg.messageId ? { messageId: msg.messageId } : {}),
            direction: msg.direction === "inbound" ? "in" : "out",
            body: msg.content ?? "",
            timestamp: msg.timestamp,
            ...(msg.messageType
              ? { messageType: msg.messageType as InboxMessage["messageType"] }
              : {}),
            ...(msg.mediaUrl
              ? { mediaUrl: resolveApiUrl(msg.mediaUrl) }
              : {}),
          };
          return {
            ...conv,
            unreadCount:
              msg.direction === "inbound"
                ? conv.unreadCount + 1
                : conv.unreadCount,
            sessionWindow: { open: true, hoursLeft: 24, minutesLeft: 0 },
            messages: [...conv.messages, nextMsg],
          };
        }),
      );
    },
    onMessageUpdated: ({ message: msg }) => {
      if (!msg?.messageId && !msg?.id) return;
      const extended = msg as typeof msg & {
        sentAt?: string | null;
        deliveredAt?: string | null;
        readAt?: string | null;
        statusUpdatedAt?: string | null;
      };
      setConversations((prev) =>
        prev.map((conv) => {
          if (msg.accountId && conv.accountId !== msg.accountId) return conv;
          return {
            ...conv,
            messages: conv.messages.map((m) =>
              m.messageId === msg.messageId || m.id === msg.id
                ? {
                    ...m,
                    deliveryState: mapDeliveryState(msg.status),
                    ...(extended.sentAt ? { sentAt: extended.sentAt } : {}),
                    ...(extended.deliveredAt
                      ? { deliveredAt: extended.deliveredAt }
                      : {}),
                    ...(extended.readAt ? { readAt: extended.readAt } : {}),
                    ...(extended.statusUpdatedAt
                      ? { statusUpdatedAt: extended.statusUpdatedAt }
                      : {}),
                  }
                : m,
            ),
          };
        }),
      );
    },
  });

  const setDraft = React.useCallback((convId: string, draft: string) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === convId ? { ...c, draft } : c)),
    );
  }, []);

  const markRead = React.useCallback(
    (convId: string) => {
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c)),
      );
      if (isLiveMode) {
        void apiRequest(`/api/whatsapp/chats/${convId}/read`, {
          method: "PATCH",
        }).catch(() => {});
      }
    },
    [isLiveMode],
  );

  const sendMessage = React.useCallback(
    async (
      convId: string,
      body: string,
      attachment?: { file: File; isVoice?: boolean } | null,
    ): Promise<{ ok: boolean; error?: string }> => {
      const trimmed = body.trim();
      if (!trimmed && !attachment) {
        return { ok: false, error: "Message cannot be empty." };
      }

      const target = conversations.find((c) => c.id === convId);
      if (!target) return { ok: false, error: "Conversation not found." };

      if (!target.sessionWindow.open || target.sessionWindow.templateOnly) {
        return {
          ok: false,
          error:
            "Session closed. Send an approved template until the contact replies.",
        };
      }

      const inferredType: InboxMessage["messageType"] = attachment
        ? attachment.isVoice
          ? "voice"
          : attachment.file.type.startsWith("image/")
            ? "image"
            : attachment.file.type.startsWith("video/")
              ? "video"
              : attachment.file.type.startsWith("audio/")
                ? "audio"
                : "document"
        : "text";

      const optimisticPreviewUrl =
        attachment &&
        typeof URL !== "undefined" &&
        typeof URL.createObjectURL === "function"
          ? URL.createObjectURL(attachment.file)
          : null;

      const optimisticId = `tmp-${Date.now()}`;
      const optimisticMsg: InboxMessage = {
        id: optimisticId,
        direction: "out",
        body:
          inferredType === "voice"
            ? trimmed || "Voice note"
            : trimmed || (attachment ? attachment.file.name : ""),
        timestamp: new Date().toISOString(),
        deliveryState: "Pending",
        messageType: inferredType,
        ...(optimisticPreviewUrl ? { mediaUrl: optimisticPreviewUrl } : {}),
      };

      const prevSnapshot = conversations;
      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                draft: "",
                messages: [...c.messages, optimisticMsg],
              }
            : c,
        ),
      );

      if (!isLiveMode) {
        return { ok: true };
      }

      try {
        let mediaId: string | undefined;
        let mediaUrl: string | undefined;
        let mediaType: InboxMessage["messageType"] | undefined;
        if (attachment) {
          const contentBase64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              const res = String(reader.result ?? "");
              resolve(res.includes(",") ? (res.split(",")[1] ?? "") : res);
            };
            reader.onerror = () => reject(new Error("Failed to read file"));
            reader.readAsDataURL(attachment.file);
          });
          const uploadRes = await apiRequest<{
            data: { id: string; mediaType?: InboxMessage["messageType"] };
          }>("/api/whatsapp/media", {
            method: "POST",
            body: JSON.stringify({
              accountId: target.accountId,
              chatId: target.id,
              fileName: attachment.file.name,
              mimeType: attachment.file.type || "application/octet-stream",
              size: attachment.file.size,
              contentBase64,
            }),
          });
          mediaId = uploadRes.data.id;
          mediaUrl = `/api/whatsapp/media/${uploadRes.data.id}/content`;
          mediaType = attachment.isVoice
            ? "voice"
            : (uploadRes.data.mediaType ?? inferredType);
        }

        let targetChatId = target.id;
        if (targetChatId.startsWith("conv-")) {
          const toDigits = normalizePhoneForMatch(
            target.remoteJid || target.contact.phone,
          );
          if (target.accountId && toDigits) {
            try {
              const chatsRes = await apiRequest<{ data: RawChat[] }>(
                `/api/whatsapp/accounts/${target.accountId}/chats`,
              );
              const matched = (chatsRes.data ?? []).find(
                (ch) => normalizePhoneForMatch(ch.remoteJid) === toDigits,
              );
              if (matched) {
                targetChatId = matched.id;
                setConversations((prev) =>
                  prev.map((c) =>
                    c.id === target.id ? { ...c, id: matched.id } : c,
                  ),
                );
              }
            } catch {
              // Fall back to account-level send below
            }
          }
        }

        const sendRes =
          targetChatId.startsWith("conv-") && !mediaId
            ? await apiRequest<{ data: RawMessage }>(
                `/api/whatsapp/accounts/${target.accountId}/messages`,
                {
                  method: "POST",
                  body: JSON.stringify({
                    to: normalizePhoneForMatch(
                      target.contact.phone || target.remoteJid,
                    ),
                    text: trimmed,
                  }),
                },
              )
            : await apiRequest<{ data: RawMessage }>(
                `/api/whatsapp/chats/${targetChatId}/messages`,
                {
                  method: "POST",
                  body: JSON.stringify({
                    text: trimmed,
                    ...(mediaId
                      ? { mediaId, mediaUrl, messageType: mediaType }
                      : {}),
                  }),
                },
              );

        const saved = sendRes.data;
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== convId) return c;
            const alreadySynced = c.messages.some(
              (m) =>
                m.id !== optimisticId &&
                (m.id === saved.id ||
                  (Boolean(saved.messageId) &&
                    m.messageId === saved.messageId)),
            );
            if (alreadySynced) {
              return {
                ...c,
                messages: c.messages.filter((m) => m.id !== optimisticId),
              };
            }
            return {
              ...c,
              messages: c.messages.map((m) =>
                m.id === optimisticId
                  ? {
                      ...m,
                      id: saved.id,
                      ...(saved.messageId
                        ? { messageId: saved.messageId }
                        : {}),
                      deliveryState: mapDeliveryState(saved.status),
                      ...(saved.mediaUrl
                        ? { mediaUrl: resolveApiUrl(saved.mediaUrl) }
                        : {}),
                      ...(saved.messageType
                        ? { messageType: saved.messageType }
                        : {}),
                    }
                  : m,
              ),
            };
          }),
        );
        return { ok: true };
      } catch (err) {
        setConversations(prevSnapshot);
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Failed to send WhatsApp message.",
        };
      }
    },
    [conversations, isLiveMode],
  );

  const sendTemplate = React.useCallback(
    async (
      convId: string,
      template: ApprovedTemplate,
    ): Promise<{ ok: boolean; error?: string }> => {
      const target = conversations.find((c) => c.id === convId);
      if (!target) return { ok: false, error: "Conversation not found." };

      const firstName = target.contact.name.split(/\s+/)[0] || "there";
      const body = template.body.replace(/\{\{name\}\}/g, firstName);
      const optimisticId = `tpl-${Date.now()}`;
      const prevSnapshot = conversations;

      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                messages: [
                  ...c.messages,
                  {
                    id: optimisticId,
                    direction: "out",
                    body,
                    timestamp: new Date().toISOString(),
                    deliveryState: "Sent",
                    template: true,
                  },
                ],
                activity: [
                  makeActivity(
                    `Sent template ${template.name}`,
                    currentUser,
                  ),
                  ...c.activity,
                ],
              }
            : c,
        ),
      );

      if (!isLiveMode) return { ok: true };

      try {
        await apiRequest(`/api/whatsapp/chats/${target.id}/messages`, {
          method: "POST",
          body: JSON.stringify({ text: body }),
        });
        return { ok: true };
      } catch (err) {
        setConversations(prevSnapshot);
        return {
          ok: false,
          error:
            err instanceof Error ? err.message : "Failed to send template.",
        };
      }
    },
    [conversations, currentUser, isLiveMode],
  );

  const addNote = React.useCallback(
    async (
      convId: string,
      body: string,
    ): Promise<{ ok: boolean; error?: string }> => {
      const trimmed = body.trim();
      if (!trimmed) return { ok: false, error: "Note cannot be empty." };

      const prevSnapshot = conversations;
      const noteMsg: InboxMessage = {
        id: `note-${Date.now()}`,
        direction: "note",
        body: trimmed,
        timestamp: new Date().toISOString(),
        author: currentUser,
      };

      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                draft: "",
                messages: [...c.messages, noteMsg],
                activity: [
                  makeActivity("Added internal note", currentUser),
                  ...c.activity,
                ],
              }
            : c,
        ),
      );

      if (!isLiveMode) return { ok: true };

      try {
        await apiRequest(`/api/whatsapp/chats/${convId}/notes`, {
          method: "POST",
          body: JSON.stringify({ body: trimmed }),
        });
        return { ok: true };
      } catch (err) {
        setConversations(prevSnapshot);
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Failed to save note.",
        };
      }
    },
    [conversations, currentUser, isLiveMode],
  );

  const changeStatus = React.useCallback(
    async (convId: string, status: ConversationStatus) => {
      const prevSnapshot = conversations;
      const label = status.charAt(0).toUpperCase() + status.slice(1);
      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                status,
                activity: [
                  makeActivity(`Status changed to ${label}`, currentUser),
                  ...c.activity,
                ],
              }
            : c,
        ),
      );

      if (isLiveMode) {
        try {
          await apiRequest(`/api/whatsapp/chats/${convId}/status`, {
            method: "PATCH",
            body: JSON.stringify({ status: label }),
          });
        } catch {
          setConversations(prevSnapshot);
        }
      }
    },
    [conversations, currentUser, isLiveMode],
  );

  const changeAssignee = React.useCallback(
    async (convId: string, assignee: string | null) => {
      const prevSnapshot = conversations;
      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                assignee,
                activity: [
                  makeActivity(
                    assignee
                      ? `Assigned to ${assignee}`
                      : "Unassigned conversation",
                    currentUser,
                  ),
                  ...c.activity,
                ],
              }
            : c,
        ),
      );

      if (isLiveMode) {
        try {
          const matchedUser = assignee
            ? teamUsers.find(
                (u) => u.name.toLowerCase() === assignee.toLowerCase(),
              )
            : null;
          await apiRequest(`/api/whatsapp/chats/${convId}/assign`, {
            method: "PATCH",
            body: JSON.stringify({
              userId: assignee ? (matchedUser?.id ?? undefined) : null,
            }),
          });
        } catch {
          setConversations(prevSnapshot);
        }
      }
    },
    [conversations, currentUser, isLiveMode, teamUsers],
  );

  const editContact = React.useCallback(
    (convId: string, patch: Partial<ContactProfile>) => {
      const target = conversations.find((c) => c.id === convId);
      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                contact: { ...c.contact, ...patch },
                activity: [
                  makeActivity("Updated contact details", currentUser),
                  ...c.activity,
                ],
              }
            : c,
        ),
      );

      if (!isLiveMode || !target) return;

      const merged = { ...target.contact, ...patch };
      const isPersistedContact =
        Boolean(merged.id) && !merged.id.startsWith("ct-");
      if (isPersistedContact) {
        void apiRequest<{ data?: RawCrmContact }>(
          `/api/v1/contacts/${merged.id}`,
          {
            method: "PATCH",
            body: JSON.stringify({
              name: merged.name,
              phone: merged.phone,
              email: merged.email,
              company: merged.company,
              tags: merged.tags,
              leadStatus: mapStageToLeadStatus(merged.stage),
              agent: merged.leadOwner,
              contractValue: merged.leadValue,
            }),
          },
        ).catch(() => {});
      } else {
        void apiRequest<{ data?: RawCrmContact }>("/api/v1/contacts", {
          method: "POST",
          body: JSON.stringify({
            name: merged.name,
            phone: merged.phone,
            email: merged.email || undefined,
            company: merged.company || undefined,
            tags: merged.tags,
            leadStatus: mapStageToLeadStatus(merged.stage),
            agent: merged.leadOwner || currentUser,
            contractValue: merged.leadValue || undefined,
          }),
        })
          .then((res) => {
            const createdId = res.data?.id;
            if (!createdId) return;
            setConversations((prev) =>
              prev.map((c) =>
                c.id === convId
                  ? {
                      ...c,
                      contact: {
                        ...c.contact,
                        id: createdId,
                        leadRecord: `CRM-${createdId.slice(0, 6).toUpperCase()}`,
                      },
                    }
                  : c,
              ),
            );
          })
          .catch(() => {});
      }

      if (merged.linkedLeadId) {
        void apiRequest(`/api/v1/leads/${merged.linkedLeadId}`, {
          method: "PATCH",
          body: JSON.stringify({
            stage: merged.stage,
            value: merged.leadValue || "$0 / yr",
            owner: merged.leadOwner || currentUser,
            company: merged.company || merged.name,
          }),
        }).catch(() => {});
      }

      void apiRequest(`/api/whatsapp/chats/${convId}/labels`, {
        method: "PATCH",
        body: JSON.stringify({
          labels: encodeChatLabels(
            merged.tags,
            target.team,
            merged.customFields,
          ),
        }),
      }).catch(() => {});
    },
    [conversations, currentUser, isLiveMode],
  );

  const createLeadForConversation = React.useCallback(
    async (convId: string) => {
      const target = conversations.find((c) => c.id === convId);
      if (!target || target.contact.linkedLeadId) return;
      const title = `${target.contact.name} — WhatsApp Deal`;
      const company = target.contact.company || target.contact.name;
      const value = target.contact.leadValue || "$5,000 / yr";
      const owner = target.contact.leadOwner || currentUser;

      if (!isLiveMode) {
        const fakeId = `lead-${Date.now()}`;
        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  contact: {
                    ...c.contact,
                    linkedLeadId: fakeId,
                    leadRecord: title,
                    leadValue: value,
                  },
                  linkedRecords: [
                    {
                      id: `rec-lead-${fakeId}`,
                      type: "Lead",
                      title,
                      href: "/pipeline",
                    },
                    ...c.linkedRecords,
                  ],
                  activity: [
                    makeActivity(`Created lead: ${title}`, currentUser),
                    ...c.activity,
                  ],
                }
              : c,
          ),
        );
        return;
      }

      try {
        const res = await apiRequest<{ item?: RawCrmLead; data?: RawCrmLead }>(
          "/api/v1/leads",
          {
            method: "POST",
            body: JSON.stringify({
              title,
              company,
              value,
              stage: target.contact.stage,
              owner,
              priority: "Medium",
              tag: target.contact.tags[0] || "WhatsApp",
            }),
          },
        );
        const created = res.item ?? res.data;
        if (!created?.id) return;
        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  contact: {
                    ...c.contact,
                    linkedLeadId: created.id,
                    leadRecord: created.title,
                    leadValue: created.value,
                  },
                  linkedRecords: [
                    {
                      id: `rec-lead-${created.id}`,
                      type: "Lead",
                      title: created.title,
                      href: "/pipeline",
                    },
                    ...c.linkedRecords.filter((r) => r.type !== "Lead"),
                  ],
                  activity: [
                    makeActivity(`Created lead: ${created.title}`, currentUser),
                    ...c.activity,
                  ],
                }
              : c,
          ),
        );
      } catch {
        // Keep current state on error
      }
    },
    [conversations, currentUser, isLiveMode],
  );

  const addFollowUp = React.useCallback(
    (
      convId: string,
      text: string,
      due: FollowUpDue,
    ): { ok: boolean; error?: string } => {
      const trimmed = text.trim();
      if (!trimmed) {
        return { ok: false, error: "Follow-up text is required." };
      }
      const target = conversations.find((c) => c.id === convId);
      const tempId = `fu-${Date.now()}`;
      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                followUps: [
                  {
                    id: tempId,
                    text: trimmed,
                    due,
                    done: false,
                    createdAt: new Date().toISOString(),
                  },
                  ...c.followUps,
                ],
                activity: [
                  makeActivity(`Added follow-up (${due})`, currentUser),
                  ...c.activity,
                ],
              }
            : c,
        ),
      );
      if (isLiveMode && target) {
        void apiRequest<{ item?: RawCrmTask; data?: RawCrmTask }>(
          "/api/v1/tasks",
          {
            method: "POST",
            body: JSON.stringify({
              title: `[Follow-up] ${trimmed}`,
              customer: target.contact.name,
              relatedLead: target.contact.leadRecord || target.id,
              agent: target.assignee || currentUser,
              dueDate: due,
              priority: "Medium",
            }),
          },
        )
          .then((res) => {
            const savedId = (res.item ?? res.data)?.id;
            if (!savedId) return;
            setConversations((prev) =>
              prev.map((c) =>
                c.id === convId
                  ? {
                      ...c,
                      followUps: c.followUps.map((f) =>
                        f.id === tempId ? { ...f, id: savedId } : f,
                      ),
                    }
                  : c,
              ),
            );
          })
          .catch(() => {});
      }
      return { ok: true };
    },
    [conversations, currentUser, isLiveMode],
  );

  const toggleFollowUp = React.useCallback(
    (convId: string, followUpId: string) => {
      let nextDone: boolean | undefined;
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== convId) return c;
          const next = c.followUps.map((f) => {
            if (f.id === followUpId) {
              nextDone = !f.done;
              return { ...f, done: !f.done };
            }
            return f;
          });
          const toggled = next.find((f) => f.id === followUpId);
          return {
            ...c,
            followUps: next,
            activity: [
              makeActivity(
                toggled?.done
                  ? `Completed follow-up: ${toggled.text}`
                  : `Reopened follow-up: ${toggled?.text ?? ""}`,
                currentUser,
              ),
              ...c.activity,
            ],
          };
        }),
      );
      if (isLiveMode && nextDone !== undefined && !followUpId.startsWith("fu-")) {
        void apiRequest(`/api/v1/tasks/${followUpId}`, {
          method: "PATCH",
          body: JSON.stringify({ completed: nextDone }),
        }).catch(() => {});
      }
    },
    [currentUser, isLiveMode],
  );

  const removeFollowUp = React.useCallback(
    (convId: string, followUpId: string) => {
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== convId) return c;
          const target = c.followUps.find((f) => f.id === followUpId);
          return {
            ...c,
            followUps: c.followUps.filter((f) => f.id !== followUpId),
            activity: [
              makeActivity(
                `Removed follow-up: ${target?.text ?? ""}`,
                currentUser,
              ),
              ...c.activity,
            ],
          };
        }),
      );
    },
    [currentUser],
  );

  const changeTeam = React.useCallback(
    (convId: string, team: string | null) => {
      const target = conversations.find((c) => c.id === convId);
      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                team,
                activity: [
                  makeActivity(
                    team ? `Team assigned: ${team}` : "Team unassigned",
                    currentUser,
                  ),
                  ...c.activity,
                ],
              }
            : c,
        ),
      );
      if (isLiveMode && target) {
        void apiRequest(`/api/whatsapp/chats/${convId}/labels`, {
          method: "PATCH",
          body: JSON.stringify({
            labels: encodeChatLabels(
              target.contact.tags,
              team,
              target.contact.customFields,
            ),
          }),
        }).catch(() => {});
      }
    },
    [conversations, currentUser, isLiveMode],
  );

  const addTask = React.useCallback(
    (
      convId: string,
      title: string,
      due: string,
    ): { ok: boolean; error?: string } => {
      const trimmed = title.trim();
      if (!trimmed) {
        return { ok: false, error: "Task title is required." };
      }
      const target = conversations.find((c) => c.id === convId);
      const tempId = `tsk-${Date.now()}`;
      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                tasks: [
                  {
                    id: tempId,
                    title: trimmed,
                    due: due.trim() || "Upcoming",
                    done: false,
                  },
                  ...c.tasks,
                ],
                activity: [
                  makeActivity(`Created task: ${trimmed}`, currentUser),
                  ...c.activity,
                ],
              }
            : c,
        ),
      );
      if (isLiveMode && target) {
        void apiRequest<{ item?: RawCrmTask; data?: RawCrmTask }>(
          "/api/v1/tasks",
          {
            method: "POST",
            body: JSON.stringify({
              title: trimmed,
              customer: target.contact.name,
              relatedLead: target.contact.leadRecord || target.id,
              agent: target.assignee || currentUser,
              dueDate: due.trim() || "Upcoming",
              priority: "Normal",
            }),
          },
        )
          .then((res) => {
            const savedId = (res.item ?? res.data)?.id;
            if (!savedId) return;
            setConversations((prev) =>
              prev.map((c) =>
                c.id === convId
                  ? {
                      ...c,
                      tasks: c.tasks.map((t) =>
                        t.id === tempId ? { ...t, id: savedId } : t,
                      ),
                    }
                  : c,
              ),
            );
          })
          .catch(() => {});
      }
      return { ok: true };
    },
    [conversations, currentUser, isLiveMode],
  );

  const toggleTask = React.useCallback(
    (convId: string, taskId: string) => {
      let nextDone: boolean | undefined;
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== convId) return c;
          const next = c.tasks.map((t) => {
            if (t.id === taskId) {
              nextDone = !t.done;
              return { ...t, done: !t.done };
            }
            return t;
          });
          const toggled = next.find((t) => t.id === taskId);
          return {
            ...c,
            tasks: next,
            activity: [
              makeActivity(
                toggled?.done
                  ? `Completed task: ${toggled.title}`
                  : `Reopened task: ${toggled?.title ?? ""}`,
                currentUser,
              ),
              ...c.activity,
            ],
          };
        }),
      );
      if (isLiveMode && nextDone !== undefined && !taskId.startsWith("tsk-")) {
        void apiRequest(`/api/v1/tasks/${taskId}`, {
          method: "PATCH",
          body: JSON.stringify({ completed: nextDone }),
        }).catch(() => {});
      }
    },
    [currentUser, isLiveMode],
  );

  const removeTask = React.useCallback(
    (convId: string, taskId: string) => {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? { ...c, tasks: c.tasks.filter((t) => t.id !== taskId) }
            : c,
        ),
      );
    },
    [],
  );

  const upsertCustomField = React.useCallback(
    (convId: string, key: string, value: string) => {
      const k = key.trim();
      const v = value.trim();
      if (!k || !v) return;
      const target = conversations.find((c) => c.id === convId);
      let updatedFields: CustomFieldItem[] = [];
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== convId) return c;
          const exists = c.contact.customFields.some(
            (f) => f.key.toLowerCase() === k.toLowerCase(),
          );
          const nextFields = exists
            ? c.contact.customFields.map((f) =>
                f.key.toLowerCase() === k.toLowerCase()
                  ? { key: f.key, value: v }
                  : f,
              )
            : [...c.contact.customFields, { key: k, value: v }];
          updatedFields = nextFields;
          return {
            ...c,
            contact: { ...c.contact, customFields: nextFields },
            activity: [
              makeActivity(`Updated custom field ${k}`, currentUser),
              ...c.activity,
            ],
          };
        }),
      );
      if (isLiveMode && target) {
        void apiRequest(`/api/whatsapp/chats/${convId}/labels`, {
          method: "PATCH",
          body: JSON.stringify({
            labels: encodeChatLabels(
              target.contact.tags,
              target.team,
              updatedFields,
            ),
          }),
        }).catch(() => {});
      }
    },
    [conversations, currentUser, isLiveMode],
  );

  const removeCustomField = React.useCallback(
    (convId: string, key: string) => {
      const target = conversations.find((c) => c.id === convId);
      let updatedFields: CustomFieldItem[] = [];
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== convId) return c;
          updatedFields = c.contact.customFields.filter((f) => f.key !== key);
          return {
            ...c,
            contact: {
              ...c.contact,
              customFields: updatedFields,
            },
          };
        }),
      );
      if (isLiveMode && target) {
        void apiRequest(`/api/whatsapp/chats/${convId}/labels`, {
          method: "PATCH",
          body: JSON.stringify({
            labels: encodeChatLabels(
              target.contact.tags,
              target.team,
              updatedFields,
            ),
          }),
        }).catch(() => {});
      }
    },
    [conversations, isLiveMode],
  );

  const startNewChat = React.useCallback(
    async (input: {
      name: string;
      phone: string;
      templateId: string;
    }): Promise<{
      ok: boolean;
      conversationId?: string;
      duplicate?: boolean;
      error?: string;
    }> => {
      const normalizedInput = normalizePhoneForMatch(input.phone);
      if (normalizedInput.length < 7) {
        return { ok: false, error: "Enter a valid WhatsApp number." };
      }

      const existing = conversations.find(
        (c) => normalizePhoneForMatch(c.contact.phone) === normalizedInput,
      );
      if (existing) {
        return { ok: true, conversationId: existing.id, duplicate: true };
      }

      const template =
        APPROVED_TEMPLATES.find((t) => t.id === input.templateId) ??
        APPROVED_TEMPLATES[0];
      const contactName = input.name.trim() || input.phone.trim();
      const firstName = contactName.split(/\s+/)[0] || "there";
      const body = template.body.replace(/\{\{name\}\}/g, firstName);
      const formattedPhone = input.phone.trim().startsWith("+")
        ? input.phone.trim()
        : `+${normalizedInput}`;

      const newId = `conv-${Date.now()}`;
      const accountId =
        (selectedAccountId !== "all"
          ? selectedAccountId
          : accounts[0]?.id) ?? "acc-main";

      const newConv: Conversation = {
        id: newId,
        accountId,
        accountLabel: accounts[0]?.name ?? "Main Support",
        remoteJid: `${normalizedInput}@s.whatsapp.net`,
        contact: {
          id: `ct-${newId}`,
          name: contactName,
          phone: formattedPhone,
          email: "",
          company: "",
          stage: "New",
          leadRecord: `LD-${Math.floor(1000 + Math.random() * 9000)}`,
          leadSource: "WhatsApp outbound",
          leadValue: "",
          leadOwner: currentUser,
          tags: ["WhatsApp"],
          segments: [],
          customFields: [],
        },
        status: "open",
        assignee: currentUser,
        team: null,
        unreadCount: 0,
        sessionWindow: {
          open: false,
          hoursLeft: 0,
          minutesLeft: 0,
          templateOnly: true,
        },
        draft: "",
        messages: [
          {
            id: `msg-${Date.now()}`,
            direction: "out",
            body,
            timestamp: new Date().toISOString(),
            deliveryState: "Sent",
            template: true,
          },
        ],
        followUps: [],
        tasks: [],
        history: [],
        linkedRecords: [],
        activity: [
          makeActivity(
            `Started chat with template ${template.name}`,
            currentUser,
          ),
        ],
      };

      setConversations((prev) => [newConv, ...prev]);

      let resolvedId = newId;
      if (isLiveMode && accounts[0]) {
        try {
          await apiRequest(`/api/whatsapp/accounts/${accountId}/messages`, {
            method: "POST",
            body: JSON.stringify({ to: normalizedInput, text: body }),
          });
          const chatsRes = await apiRequest<{ data: RawChat[] }>(
            `/api/whatsapp/accounts/${accountId}/chats`,
          );
          const matched = (chatsRes.data ?? []).find(
            (ch) => normalizePhoneForMatch(ch.remoteJid) === normalizedInput,
          );
          if (matched) {
            resolvedId = matched.id;
            setConversations((prev) =>
              prev.map((c) =>
                c.id === newId ? { ...c, id: matched.id } : c,
              ),
            );
          }
        } catch {
          // Keep optimistic thread if offline; user can retry.
        }
      }

      return { ok: true, conversationId: resolvedId, duplicate: false };
    },
    [accounts, conversations, currentUser, isLiveMode, selectedAccountId],
  );

  const teamAssignees = React.useMemo(
    () =>
      teamUsers.length > 0
        ? teamUsers.map((u) => u.name)
        : Array.from(TEAM_ASSIGNEES),
    [teamUsers],
  );

  return {
    accounts,
    selectedAccountId,
    setSelectedAccountId,
    conversations,
    teamAssignees,
    loading,
    error,
    isLiveMode,
    currentUser,
    reload: loadInbox,
    setDraft,
    markRead,
    sendMessage,
    sendTemplate,
    addNote,
    changeStatus,
    changeAssignee,
    changeTeam,
    editContact,
    createLeadForConversation,
    addFollowUp,
    toggleFollowUp,
    removeFollowUp,
    addTask,
    toggleTask,
    removeTask,
    upsertCustomField,
    removeCustomField,
    startNewChat,
  };
}
