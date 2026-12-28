import { randomUUID } from "node:crypto";
import { env } from "../../config/env";
import { getSupabaseAdminClient, isSupabaseAdminConfigured } from "../../config/supabase";
import { repositories } from "../../data";
import { crmRepository } from "../../db/crm.repository";
import { AppError } from "../auth/errors";
import { normalizePhoneDigits, phonesMatch } from "./phone";
import type {
  WhatsAppAccountRecord,
  WhatsAppChatNoteRecord,
  WhatsAppChatRecord,
  WhatsAppConnectionStatus,
  WhatsAppMediaRecord,
  WhatsAppMessageRecord,
  WhatsAppSavedReplyRecord,
} from "./whatsapp.types";

export interface WhatsAppSessionRow {
  encrypted: string;
  version: number;
}

export interface WhatsAppOutboxRecord {
  id: string;
  accountId: string;
  contactId: string | null;
  recipient: string;
  messageType: string;
  payload: Record<string, unknown>;
  status: "pending" | "processing" | "sent" | "failed";
  attempts: number;
  nextRetryAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WhatsAppEventRecord {
  id: string;
  accountId: string;
  eventType: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface MessageListOptions {
  remoteJid?: string;
  cursor?: string;
  limit?: number;
}

export interface ChatListOptions {
  limit?: number;
  offset?: number;
}

export const DEFAULT_ORGANIZATION_ID = "00000000-0000-4000-8000-000000000100";

const STATUS_RANK: Record<string, number> = {
  queued: 1,
  pending: 1,
  failed: 1,
  sent: 2,
  received: 2,
  delivered: 3,
  read: 4,
};

function canTransitionStatus(current: string, next: string): boolean {
  const curNorm = current.trim().toLowerCase();
  const nextNorm = next.trim().toLowerCase();
  if (curNorm === nextNorm) return true;
  const curRank = STATUS_RANK[curNorm] ?? 0;
  const nextRank = STATUS_RANK[nextNorm] ?? 0;
  // Never downgrade READ -> DELIVERED/SENT/PENDING, and never overwrite SENT+ with FAILED.
  if (nextRank < curRank) return false;
  if (nextNorm === "failed" && curRank >= 2) return false;
  return true;
}

export class WhatsAppRepository {
  private memAccounts = new Map<string, WhatsAppAccountRecord>();
  private memSessions = new Map<string, WhatsAppSessionRow>();
  private memMessages = new Map<string, WhatsAppMessageRecord[]>();
  private memChats = new Map<string, WhatsAppChatRecord[]>();

  private memOutbox = new Map<string, WhatsAppOutboxRecord[]>();
  private memEvents = new Map<string, WhatsAppEventRecord[]>();
  private memLidMap = new Map<string, { phoneJid: string; phoneNumber: string | null }>();
  private memNotes = new Map<string, WhatsAppChatNoteRecord[]>();
  private memSavedReplies: WhatsAppSavedReplyRecord[] = [
    {
      id: "sr-1",
      title: "Greeting",
      shortcut: "/hi",
      content: "Hello! Thank you for contacting us on WhatsApp. How can we help you today?",
      createdAt: new Date().toISOString(),
    },
    {
      id: "sr-2",
      title: "Follow-up",
      shortcut: "/followup",
      content: "Just checking in to see if you had any questions about our previous message.",
      createdAt: new Date().toISOString(),
    },
    {
      id: "sr-3",
      title: "Price list",
      shortcut: "/price",
      content: "Here is our current price list. Let us know which package works best for you!",
      createdAt: new Date().toISOString(),
    },
  ];
  private memMedia = new Map<string, WhatsAppMediaRecord>();

  private db() {
    const configured = isSupabaseAdminConfigured();
    if (!configured && env.NODE_ENV === "production") {
      throw new AppError(
        503,
        "db_not_configured",
        "Database persistence is not configured",
      );
    }
    return configured ? getSupabaseAdminClient() : null;
  }

  async isAdminUser(userId: string): Promise<boolean> {
    if (!userId) return false;
    const user = await repositories.users.findById(userId);
    if (!user) return false;
    const role = await repositories.roles.findById(user.roleId);
    return role?.slug === "owner" || role?.slug === "administrator";
  }

  async isSharedWorkspaceDefault(account: WhatsAppAccountRecord): Promise<boolean> {
    if (!account.isDefault) return false;
    return this.isAdminUser(account.userId);
  }

  async listAccounts(userId: string): Promise<WhatsAppAccountRecord[]> {
    const all = await this.listAllAccounts();
    const candidateOwnerIds = Array.from(
      new Set(
        all
          .filter((a) => a.isDefault && a.userId !== userId)
          .map((a) => a.userId),
      ),
    );
    const adminOwnerIds = new Set<string>();
    if (candidateOwnerIds.length > 0) {
      const checks = await Promise.all(
        candidateOwnerIds.map(async (ownerId) => ({
          ownerId,
          isAdmin: await this.isAdminUser(ownerId),
        })),
      );
      for (const c of checks) {
        if (c.isAdmin) adminOwnerIds.add(c.ownerId);
      }
    }
    return all.filter(
      (account) =>
        account.userId === userId ||
        (account.isDefault && adminOwnerIds.has(account.userId)),
    );
  }

  async listAllAccounts(): Promise<WhatsAppAccountRecord[]> {
    const supabase = this.db();
    if (supabase) {
      const { data, error } = await supabase
        .from("whatsapp_accounts")
        .select("*")
        .order("created_at", { ascending: true });
      if (!error && data) return data.map(this.mapAccount);
    }
    return Array.from(this.memAccounts.values());
  }

  private async resolveOrganizationIdForAccount(
    accountId: string,
    fallback = DEFAULT_ORGANIZATION_ID,
  ): Promise<string> {
    const cached = this.memAccounts.get(accountId)?.organizationId;
    if (cached) return cached;
    const supabase = this.db();
    if (supabase) {
      const { data } = await supabase
        .from("whatsapp_accounts")
        .select("organization_id")
        .eq("id", accountId)
        .maybeSingle();
      if (data?.organization_id) {
        return String(data.organization_id);
      }
    }
    return fallback;
  }

  async createAccount(account: WhatsAppAccountRecord): Promise<WhatsAppAccountRecord> {
    const organizationId = account.organizationId ?? DEFAULT_ORGANIZATION_ID;
    const record: WhatsAppAccountRecord = { ...account, organizationId };
    const supabase = this.db();
    if (supabase) {
      const { error } = await supabase.from("whatsapp_accounts").upsert({
        id: record.id,
        organization_id: organizationId,
        user_id: record.userId,
        name: record.name,
        phone_number: record.phoneNumber,
        status: record.status,
        is_default: record.isDefault,
        last_connected_at: record.lastConnectedAt,
        created_at: record.createdAt,
        updated_at: record.updatedAt,
      });
      if (error) {
        throw new AppError(500, "db_error", "Failed to persist WhatsApp account");
      }
    }
    this.memAccounts.set(record.id, record);
    return record;
  }

  async findAccount(accountId: string, userId: string): Promise<WhatsAppAccountRecord | null> {
    const accounts = await this.listAccounts(userId);
    return accounts.find((a) => a.id === accountId) || null;
  }

  async canManageAccount(
    accountId: string,
    userId: string,
  ): Promise<WhatsAppAccountRecord | null> {
    const existing = await this.findAccount(accountId, userId);
    if (!existing) return null;
    if (existing.userId === userId) return existing;
    if ((await this.isSharedWorkspaceDefault(existing)) && (await this.isAdminUser(userId))) {
      return existing;
    }
    return null;
  }

  async updateAccount(
    accountId: string,
    userId: string,
    updates: {
      name?: string;
      isDefault?: boolean;
      status?: WhatsAppConnectionStatus;
      phoneNumber?: string | null;
      lastConnectedAt?: string | null;
    },
  ): Promise<WhatsAppAccountRecord | null> {
    const existing = await this.canManageAccount(accountId, userId);
    if (!existing) return null;
    if (updates.name !== undefined) existing.name = updates.name;
    if (updates.isDefault !== undefined) existing.isDefault = updates.isDefault;
    if (updates.status !== undefined) existing.status = updates.status;
    if (updates.phoneNumber !== undefined) existing.phoneNumber = updates.phoneNumber;
    if (updates.lastConnectedAt !== undefined) existing.lastConnectedAt = updates.lastConnectedAt;
    existing.updatedAt = new Date().toISOString();
    await this.createAccount(existing);
    return existing;
  }

  async deleteAccount(accountId: string, userId?: string): Promise<boolean> {
    if (userId) {
      const existing = await this.canManageAccount(accountId, userId);
      if (!existing) return false;
    }
    this.memAccounts.delete(accountId);
    this.memSessions.delete(accountId);
    this.memMessages.delete(accountId);
    this.memChats.delete(accountId);
    const supabase = this.db();
    if (supabase) {
      await supabase.from("whatsapp_accounts").delete().eq("id", accountId);
    }
    return true;
  }

  async getSession(accountId: string): Promise<WhatsAppSessionRow | null> {
    const mem = this.memSessions.get(accountId);
    if (mem) return mem;
    const supabase = this.db();
    if (supabase) {
      const { data } = await supabase
        .from("whatsapp_sessions")
        .select("encrypted_credentials, encryption_version")
        .eq("account_id", accountId)
        .single();
      if (data?.encrypted_credentials) {
        return {
          encrypted: data.encrypted_credentials,
          version: data.encryption_version ?? 1,
        };
      }
    }
    return null;
  }

  async saveSession(accountId: string, encrypted: string, version = 1): Promise<void> {
    this.memSessions.set(accountId, { encrypted, version });
    const supabase = this.db();
    if (supabase) {
      const { error } = await supabase.from("whatsapp_sessions").upsert(
        {
          account_id: accountId,
          encrypted_credentials: encrypted,
          encryption_version: version,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "account_id" },
      );
      if (error) {
        throw new AppError(500, "db_error", "Failed to persist WhatsApp session");
      }
    }
  }

  async deleteSession(accountId: string): Promise<void> {
    this.memSessions.delete(accountId);
    const supabase = this.db();
    if (supabase) {
      await supabase.from("whatsapp_sessions").delete().eq("account_id", accountId);
    }
  }

  async findContactIdByPhone(phone: string): Promise<string | null> {
    if (!phone.trim()) return null;
    const supabase = this.db();
    if (supabase) {
      const { data, error } = await supabase
        .from("crm_contacts")
        .select("id, phone, whatsapp_id")
        .limit(500);
      if (!error && data) {
        const match = data.find(
          (row) =>
            phonesMatch(String(row.phone ?? ""), phone) ||
            phonesMatch(String(row.whatsapp_id ?? ""), phone),
        );
        if (match?.id) return String(match.id);
      }
    }

    const contacts = await crmRepository.listContacts();
    const localMatch = contacts.find((c) => phonesMatch(c.phone, phone));
    return localMatch?.id ?? null;
  }

  async findOrCreateContactForPhone(params: {
    phone: string;
    name?: string | null;
  }): Promise<string | null> {
    const digits = normalizePhoneDigits(params.phone);
    if (digits.length < 7) return null;

    const existingId = await this.findContactIdByPhone(digits);
    if (existingId) return existingId;

    const formattedPhone = `+${digits}`;
    const displayName = params.name?.trim() || formattedPhone;
    const created = await crmRepository.createContact({
      name: displayName,
      role: "",
      company: "",
      phone: formattedPhone,
      email: "",
      location: "",
      tags: ["WhatsApp"],
      agent: "Unassigned",
      leadStatus: "New Lead",
      companySize: "",
      contractValue: "",
    });
    return created.id;
  }

  async insertMessage(msg: WhatsAppMessageRecord): Promise<boolean> {
    const list = this.memMessages.get(msg.accountId) || [];
    if (list.some((m) => m.messageId === msg.messageId)) {
      return false;
    }
    list.push(msg);
    this.memMessages.set(msg.accountId, list);
    const supabase = this.db();
    if (supabase) {
      const organizationId =
        msg.organizationId ??
        (await this.resolveOrganizationIdForAccount(msg.accountId));
      const { error } = await supabase.from("whatsapp_messages").upsert(
        {
          id: msg.id,
          organization_id: organizationId,
          account_id: msg.accountId,
          contact_id: msg.contactId,
          remote_jid: msg.remoteJid,
          message_id: msg.messageId,
          direction: msg.direction,
          message_type: msg.messageType,
          content: msg.content,
          media_url: msg.mediaUrl,
          status: msg.status,
          timestamp: msg.timestamp,
          ...(msg.senderJid !== undefined ? { sender_jid: msg.senderJid } : {}),
          ...(msg.senderName !== undefined ? { sender_name: msg.senderName } : {}),
          ...(msg.quotedMessageId !== undefined
            ? { quoted_message_id: msg.quotedMessageId }
            : {}),
          ...(msg.quotedContent !== undefined
            ? { quoted_content: msg.quotedContent }
            : {}),
          ...(msg.isEdited !== undefined ? { is_edited: msg.isEdited } : {}),
          ...(msg.isDeleted !== undefined ? { is_deleted: msg.isDeleted } : {}),
        },
        { onConflict: "account_id,message_id" },
      );
      if (error) {
        throw new AppError(500, "db_error", "Failed to persist WhatsApp message");
      }
    }
    return true;
  }

  async updateMessage(
    accountId: string,
    id: string,
    updates: Partial<
      Pick<
        WhatsAppMessageRecord,
        | "messageId"
        | "status"
        | "content"
        | "mediaUrl"
        | "sentAt"
        | "deliveredAt"
        | "readAt"
        | "statusUpdatedAt"
      >
    >,
  ): Promise<WhatsAppMessageRecord | null> {
    const list = this.memMessages.get(accountId) || [];
    let target = list.find((m) => m.id === id || m.messageId === id);
    const supabase = this.db();
    if (!target && supabase) {
      const { data } = await supabase
        .from("whatsapp_messages")
        .select("*")
        .eq("account_id", accountId)
        .or(`id.eq.${id},message_id.eq.${id}`)
        .maybeSingle();
      if (data) {
        target = this.mapMessage(data);
        list.push(target);
        this.memMessages.set(accountId, list);
      }
    }
    if (!target) return null;
    Object.assign(target, updates);
    if (supabase) {
      const dbPatch: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };
      if (updates.messageId !== undefined) dbPatch.message_id = updates.messageId;
      if (updates.status !== undefined) dbPatch.status = updates.status;
      if (updates.content !== undefined) dbPatch.content = updates.content;
      if (updates.mediaUrl !== undefined) dbPatch.media_url = updates.mediaUrl;
      if (updates.sentAt !== undefined) dbPatch.sent_at = updates.sentAt;
      if (updates.deliveredAt !== undefined) {
        dbPatch.delivered_at = updates.deliveredAt;
      }
      if (updates.readAt !== undefined) dbPatch.read_at = updates.readAt;
      if (updates.statusUpdatedAt !== undefined) {
        dbPatch.status_updated_at = updates.statusUpdatedAt;
      }
      const { error } = await supabase
        .from("whatsapp_messages")
        .update(dbPatch)
        .eq("account_id", accountId)
        .eq("id", target.id);
      if (error) {
        throw new AppError(500, "db_error", "Failed to update WhatsApp message");
      }
    }
    return target;
  }

  async updateMessageStatus(
    accountId: string,
    messageId: string,
    status: string,
    eventTimestamp?: string,
  ): Promise<WhatsAppMessageRecord | null> {
    const existing = await this.updateMessage(accountId, messageId, {});
    if (!existing) return null;

    const normalizedNext = status.trim().toLowerCase();
    if (!canTransitionStatus(existing.status, normalizedNext)) {
      return existing;
    }

    const nowIso = eventTimestamp || new Date().toISOString();
    const patch: Partial<WhatsAppMessageRecord> = {
      status: normalizedNext,
      statusUpdatedAt: nowIso,
    };

    if (normalizedNext === "sent" && !existing.sentAt) {
      patch.sentAt = nowIso;
    }
    if (normalizedNext === "delivered") {
      if (!existing.sentAt) patch.sentAt = existing.timestamp || nowIso;
      if (!existing.deliveredAt) patch.deliveredAt = nowIso;
    }
    if (normalizedNext === "read") {
      if (!existing.sentAt) patch.sentAt = existing.timestamp || nowIso;
      if (!existing.deliveredAt) patch.deliveredAt = nowIso;
      if (!existing.readAt) patch.readAt = nowIso;
    }

    return this.updateMessage(accountId, messageId, patch);
  }

  async listMessages(
    accountId: string,
    _userId?: string,
    options: MessageListOptions = {},
  ): Promise<WhatsAppMessageRecord[]> {
    const limit = Math.min(Math.max(options.limit ?? 100, 1), 500);
    const supabase = this.db();
    if (supabase) {
      let query = supabase
        .from("whatsapp_messages")
        .select("*")
        .eq("account_id", accountId)
        .order("timestamp", { ascending: false })
        .limit(limit);

      if (options.remoteJid) {
        query = query.eq("remote_jid", options.remoteJid);
      }
      if (options.cursor) {
        query = query.lt("timestamp", options.cursor);
      }

      const { data, error } = await query;
      if (error) {
        throw new AppError(500, "db_error", "Failed to load WhatsApp messages");
      }
      return (data ?? []).map(this.mapMessage).reverse();
    }

    let list = [...(this.memMessages.get(accountId) || [])];
    if (options.remoteJid) {
      list = list.filter((m) => m.remoteJid === options.remoteJid);
    }
    if (options.cursor) {
      list = list.filter((m) => m.timestamp < options.cursor!);
    }
    return list.slice(-limit);
  }

  async saveLidMapping(
    accountId: string,
    lidJid: string,
    phoneJid: string,
    phoneNumber: string | null,
  ): Promise<void> {
    this.memLidMap.set(`${accountId}:${lidJid}`, { phoneJid, phoneNumber });
    const supabase = this.db();
    if (supabase) {
      const organizationId = await this.resolveOrganizationIdForAccount(accountId);
      await supabase.from("whatsapp_lid_map").upsert(
        {
          organization_id: organizationId,
          account_id: accountId,
          lid_jid: lidJid,
          phone_jid: phoneJid,
          phone_number: phoneNumber,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "account_id,lid_jid" },
      );
    }
  }

  async resolveLidPhone(accountId: string, lidJid: string): Promise<string | null> {
    const cached = this.memLidMap.get(`${accountId}:${lidJid}`);
    if (cached?.phoneNumber) return cached.phoneNumber;
    const supabase = this.db();
    if (supabase) {
      const { data } = await supabase
        .from("whatsapp_lid_map")
        .select("phone_jid, phone_number")
        .eq("account_id", accountId)
        .eq("lid_jid", lidJid)
        .maybeSingle();
      if (data?.phone_number) {
        this.memLidMap.set(`${accountId}:${lidJid}`, {
          phoneJid: String(data.phone_jid),
          phoneNumber: String(data.phone_number),
        });
        return String(data.phone_number);
      }
    }
    return null;
  }

  async markMessageEdited(
    accountId: string,
    targetMessageId: string,
    content: string | null,
  ): Promise<WhatsAppMessageRecord | null> {
    const list = this.memMessages.get(accountId) || [];
    const target = list.find((m) => m.messageId === targetMessageId || m.id === targetMessageId);
    if (target) {
      target.content = content;
      target.isEdited = true;
    }
    const supabase = this.db();
    if (supabase) {
      const { data } = await supabase
        .from("whatsapp_messages")
        .update({ content, is_edited: true, updated_at: new Date().toISOString() })
        .eq("account_id", accountId)
        .eq("message_id", targetMessageId)
        .select("*")
        .maybeSingle();
      if (data) return this.mapMessage(data);
    }
    return target ?? null;
  }

  async markMessageDeleted(
    accountId: string,
    targetMessageId: string,
  ): Promise<WhatsAppMessageRecord | null> {
    const list = this.memMessages.get(accountId) || [];
    const target = list.find((m) => m.messageId === targetMessageId || m.id === targetMessageId);
    if (target) {
      target.content = "This message was deleted";
      target.isDeleted = true;
    }
    const supabase = this.db();
    if (supabase) {
      const { data } = await supabase
        .from("whatsapp_messages")
        .update({
          content: "This message was deleted",
          is_deleted: true,
          updated_at: new Date().toISOString(),
        })
        .eq("account_id", accountId)
        .eq("message_id", targetMessageId)
        .select("*")
        .maybeSingle();
      if (data) return this.mapMessage(data);
    }
    return target ?? null;
  }

  async touchChat(
    accountId: string,
    remoteJid: string,
    updates: {
      contactId?: string | null;
      lastMessageId?: string | null;
      lastMessageAt?: string | null;
      incrementUnread?: boolean;
      resetUnread?: boolean;
      unreadDelta?: number;
      chatName?: string | null;
      isGroup?: boolean;
      resolvedPhone?: string | null;
      lidJid?: string | null;
    },
  ): Promise<WhatsAppChatRecord> {
    const normPhone = updates.resolvedPhone
      ? normalizePhoneDigits(updates.resolvedPhone)
      : !remoteJid.endsWith("@lid") && !remoteJid.endsWith("@g.us")
        ? normalizePhoneDigits(remoteJid)
        : "";
    const canonicalJid =
      normPhone && !remoteJid.endsWith("@g.us")
        ? `${normPhone}@s.whatsapp.net`
        : remoteJid;

    const list = this.memChats.get(accountId) || [];
    let chat = list.find(
      (c) =>
        c.remoteJid === remoteJid ||
        c.remoteJid === canonicalJid ||
        (normPhone && c.resolvedPhone && normalizePhoneDigits(c.resolvedPhone) === normPhone) ||
        (updates.lidJid && c.lidJid === updates.lidJid),
    );
    const supabase = this.db();
    if (!chat && supabase) {
      const existingList = await this.listChats(accountId, undefined, { limit: 500 });
      chat = existingList.find(
        (c) =>
          c.remoteJid === remoteJid ||
          c.remoteJid === canonicalJid ||
          (normPhone &&
            c.resolvedPhone &&
            normalizePhoneDigits(c.resolvedPhone) === normPhone) ||
          (updates.lidJid && c.lidJid === updates.lidJid),
      );
      if (chat) list.push(chat);
    }

    const effectiveJid = chat ? chat.remoteJid : canonicalJid;
    if (!chat) {
      chat = {
        id: randomUUID(),
        accountId,
        remoteJid: effectiveJid,
        contactId: updates.contactId ?? null,
        lastMessageId: updates.lastMessageId ?? null,
        lastMessageAt: updates.lastMessageAt ?? null,
        unreadCount: 0,
      };
      list.push(chat);
      this.memChats.set(accountId, list);
    }
    if (updates.contactId !== undefined) chat.contactId = updates.contactId;
    if (updates.lastMessageId !== undefined) chat.lastMessageId = updates.lastMessageId;
    if (updates.lastMessageAt !== undefined) chat.lastMessageAt = updates.lastMessageAt;
    if (updates.chatName !== undefined) chat.chatName = updates.chatName;
    if (updates.isGroup !== undefined) chat.isGroup = updates.isGroup;
    if (updates.resolvedPhone !== undefined) chat.resolvedPhone = updates.resolvedPhone;
    else if (normPhone && !chat.resolvedPhone) chat.resolvedPhone = normPhone;
    if (updates.lidJid !== undefined) chat.lidJid = updates.lidJid;
    if (updates.resetUnread) chat.unreadCount = 0;
    else if (updates.unreadDelta !== undefined) {
      chat.unreadCount = Math.max(0, chat.unreadCount + updates.unreadDelta);
    } else if (updates.incrementUnread) chat.unreadCount += 1;

    const isGroupChat = Boolean(chat.isGroup) || effectiveJid.endsWith("@g.us");
    const chatPhone =
      chat.resolvedPhone ||
      (effectiveJid.endsWith("@s.whatsapp.net")
        ? effectiveJid.replace(/@s\.whatsapp\.net$/, "")
        : "");
    if (!chat.contactId && !isGroupChat && chatPhone) {
      chat.contactId = await this.findOrCreateContactForPhone({
        phone: chatPhone,
        name: chat.chatName ?? null,
      }).catch(() => null);
    }

    if (supabase) {
      const organizationId =
        chat.organizationId ??
        (await this.resolveOrganizationIdForAccount(accountId));
      const { data, error } = await supabase
        .from("whatsapp_chats")
        .upsert(
          {
            id: chat.id,
            organization_id: organizationId,
            account_id: accountId,
            remote_jid: effectiveJid,
            contact_id: chat.contactId,
            last_message_id: chat.lastMessageId,
            last_message_at: chat.lastMessageAt,
            unread_count: chat.unreadCount,
            ...(chat.chatName !== undefined ? { chat_name: chat.chatName } : {}),
            ...(chat.isGroup !== undefined ? { is_group: chat.isGroup } : {}),
            ...(chat.resolvedPhone !== undefined
              ? { resolved_phone: chat.resolvedPhone }
              : {}),
            ...(chat.lidJid !== undefined ? { lid_jid: chat.lidJid } : {}),
            updated_at: new Date().toISOString(),
          },
          { onConflict: "account_id,remote_jid" },
        )
        .select("*")
        .single();
      if (error) {
        throw new AppError(500, "db_error", "Failed to persist WhatsApp chat");
      }
      if (data) {
        return this.mapChat(data);
      }
    }
    return chat;
  }

  async listChats(
    accountId: string,
    _userId?: string,
    options: ChatListOptions = {},
  ): Promise<WhatsAppChatRecord[]> {
    const limit = Math.min(Math.max(options.limit ?? 100, 1), 500);
    const offset = Math.max(options.offset ?? 0, 0);
    const supabase = this.db();
    if (supabase) {
      const { data, error } = await supabase
        .from("whatsapp_chats")
        .select("*")
        .eq("account_id", accountId)
        .order("last_message_at", { ascending: false, nullsFirst: false })
        .range(offset, offset + limit - 1);
      if (error) {
        throw new AppError(500, "db_error", "Failed to load WhatsApp chats");
      }
      const mapped = (data ?? []).map(this.mapChat);
      for (const chat of mapped) {
        const isGroupChat =
          Boolean(chat.isGroup) || chat.remoteJid.endsWith("@g.us");
        const chatPhone =
          chat.resolvedPhone ||
          (chat.remoteJid.endsWith("@s.whatsapp.net")
            ? chat.remoteJid.replace(/@s\.whatsapp\.net$/, "")
            : "");
        if (!chat.contactId && !isGroupChat && chatPhone) {
          const linkedId = await this.findOrCreateContactForPhone({
            phone: chatPhone,
            name: chat.chatName ?? null,
          }).catch(() => null);
          if (linkedId) {
            chat.contactId = linkedId;
            await supabase
              .from("whatsapp_chats")
              .update({ contact_id: linkedId })
              .eq("id", chat.id)
              .is("contact_id", null);
          }
        }
      }
      return mapped;
    }

    const list = [...(this.memChats.get(accountId) || [])].sort((a, b) =>
      (b.lastMessageAt ?? "").localeCompare(a.lastMessageAt ?? ""),
    );
    return list.slice(offset, offset + limit);
  }

  async findChatById(chatId: string): Promise<WhatsAppChatRecord | null> {
    for (const chats of this.memChats.values()) {
      const found = chats.find((c) => c.id === chatId);
      if (found) return found;
    }
    const supabase = this.db();
    if (supabase) {
      const { data } = await supabase
        .from("whatsapp_chats")
        .select("*")
        .eq("id", chatId)
        .maybeSingle();
      if (data) return this.mapChat(data);
    }
    return null;
  }

  async updateChatMeta(
    chatId: string,
    patch: {
      assignedUserId?: string | null;
      status?: "Open" | "Pending" | "Resolved" | "Closed" | "Archived";
      labels?: string[];
      priority?: "Normal" | "High" | "Urgent";
      unreadCount?: number;
    },
  ): Promise<WhatsAppChatRecord | null> {
    const existing = await this.findChatById(chatId);
    if (!existing) return null;
    if (patch.assignedUserId !== undefined) {
      existing.assignedUserId = patch.assignedUserId;
    }
    if (patch.status !== undefined) existing.status = patch.status;
    if (patch.labels !== undefined) existing.labels = [...patch.labels];
    if (patch.priority !== undefined) existing.priority = patch.priority;
    if (patch.unreadCount !== undefined) existing.unreadCount = patch.unreadCount;

    const list = this.memChats.get(existing.accountId) || [];
    if (!list.some((c) => c.id === existing.id)) {
      list.push(existing);
      this.memChats.set(existing.accountId, list);
    }

    const supabase = this.db();
    if (supabase) {
      await supabase
        .from("whatsapp_chats")
        .update({
          ...(patch.assignedUserId !== undefined
            ? { assigned_user_id: patch.assignedUserId }
            : {}),
          ...(patch.status !== undefined ? { status: patch.status } : {}),
          ...(patch.labels !== undefined ? { labels: patch.labels } : {}),
          ...(patch.priority !== undefined ? { priority: patch.priority } : {}),
          ...(patch.unreadCount !== undefined
            ? { unread_count: patch.unreadCount }
            : {}),
          updated_at: new Date().toISOString(),
        })
        .eq("id", chatId);
    }
    return existing;
  }

  async listChatNotes(chatId: string): Promise<WhatsAppChatNoteRecord[]> {
    return [...(this.memNotes.get(chatId) || [])];
  }

  async addChatNote(
    chatId: string,
    authorId: string,
    authorName: string,
    content: string,
  ): Promise<WhatsAppChatNoteRecord> {
    const note: WhatsAppChatNoteRecord = {
      id: randomUUID(),
      chatId,
      authorId,
      authorName,
      content,
      createdAt: new Date().toISOString(),
    };
    const list = this.memNotes.get(chatId) || [];
    list.push(note);
    this.memNotes.set(chatId, list);
    return note;
  }

  async listSavedReplies(): Promise<WhatsAppSavedReplyRecord[]> {
    return [...this.memSavedReplies];
  }

  async createSavedReply(input: {
    title: string;
    shortcut: string;
    content: string;
  }): Promise<WhatsAppSavedReplyRecord> {
    const reply: WhatsAppSavedReplyRecord = {
      id: randomUUID(),
      title: input.title,
      shortcut: input.shortcut,
      content: input.content,
      createdAt: new Date().toISOString(),
    };
    this.memSavedReplies.unshift(reply);
    return reply;
  }

  async deleteSavedReply(id: string): Promise<boolean> {
    const before = this.memSavedReplies.length;
    this.memSavedReplies = this.memSavedReplies.filter((r) => r.id !== id);
    return this.memSavedReplies.length < before;
  }

  async saveMediaRecord(
    input: Omit<WhatsAppMediaRecord, "id" | "createdAt"> & { id?: string },
  ): Promise<WhatsAppMediaRecord> {
    const record: WhatsAppMediaRecord = {
      ...input,
      id: input.id ?? randomUUID(),
      createdAt: new Date().toISOString(),
    };
    this.memMedia.set(record.id, record);
    return record;
  }

  async getMediaRecord(id: string): Promise<WhatsAppMediaRecord | null> {
    const cached = this.memMedia.get(id);
    if (cached) return cached;

    const supabase = this.db();
    if (!supabase) return null;

    const { data: msgRow } = await supabase
      .from("whatsapp_messages")
      .select("account_id, organization_id, content, created_at")
      .ilike("media_url", `%/media/${id}%`)
      .limit(1)
      .maybeSingle();

    if (!msgRow?.account_id) return null;

    const orgId =
      typeof msgRow.organization_id === "string" && msgRow.organization_id
        ? msgRow.organization_id
        : await this.resolveOrganizationIdForAccount(msgRow.account_id);
    const prefix = `${orgId}/${msgRow.account_id}`;

    const { data: chatDirs } = await supabase.storage
      .from("whatsapp-media")
      .list(prefix, { limit: 100 });

    const extToMime: Record<string, string> = {
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
      gif: "image/gif",
      mp4: "video/mp4",
      webm: "video/webm",
      ogg: "audio/ogg",
      mp3: "audio/mpeg",
      m4a: "audio/mp4",
      weba: "audio/webm",
      wav: "audio/wav",
      pdf: "application/pdf",
      doc: "application/msword",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      txt: "text/plain",
    };

    for (const dir of chatDirs ?? []) {
      if (!dir?.name) continue;
      const folder = `${prefix}/${dir.name}`;
      const { data: files } = await supabase.storage
        .from("whatsapp-media")
        .list(folder, { limit: 50, search: id });
      const match = (files ?? []).find((f) => f.name.startsWith(`${id}.`));
      if (!match) continue;

      const ext = match.name.split(".").pop()?.toLowerCase() ?? "";
      const meta = (match.metadata ?? {}) as Record<string, unknown>;
      const mimeType =
        typeof meta.mimetype === "string" && meta.mimetype
          ? meta.mimetype
          : (extToMime[ext] ?? "application/octet-stream");
      const size = typeof meta.size === "number" ? meta.size : 0;

      const reconstructed: WhatsAppMediaRecord = {
        id,
        organizationId: orgId,
        accountId: msgRow.account_id,
        userId: "",
        fileName:
          typeof msgRow.content === "string" && msgRow.content
            ? msgRow.content
            : match.name,
        mimeType,
        size,
        storagePath: `${folder}/${match.name}`,
        status: "ready",
        createdAt:
          typeof msgRow.created_at === "string"
            ? msgRow.created_at
            : new Date().toISOString(),
      };
      this.memMedia.set(id, reconstructed);
      return reconstructed;
    }

    return null;
  }

  async enqueueOutbox(
    entry: Omit<WhatsAppOutboxRecord, "id" | "createdAt" | "updatedAt">,
  ): Promise<WhatsAppOutboxRecord> {
    const now = new Date().toISOString();
    const record: WhatsAppOutboxRecord = {
      ...entry,
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    const list = this.memOutbox.get(entry.accountId) || [];
    list.push(record);
    this.memOutbox.set(entry.accountId, list);

    const supabase = this.db();
    if (supabase) {
      const organizationId = await this.resolveOrganizationIdForAccount(
        entry.accountId,
      );
      const { error } = await supabase.from("whatsapp_outbox").insert({
        id: record.id,
        organization_id: organizationId,
        account_id: record.accountId,
        contact_id: record.contactId,
        recipient: record.recipient,
        message_type: record.messageType,
        payload: record.payload,
        status: record.status,
        attempts: record.attempts,
        next_retry_at: record.nextRetryAt,
        created_at: record.createdAt,
        updated_at: record.updatedAt,
      });
      if (error) {
        throw new AppError(500, "db_error", "Failed to enqueue WhatsApp outbox item");
      }
    }
    return record;
  }

  async updateOutbox(
    accountId: string,
    id: string,
    patch: Partial<Pick<WhatsAppOutboxRecord, "status" | "attempts" | "nextRetryAt">>,
  ): Promise<void> {
    const list = this.memOutbox.get(accountId) || [];
    const target = list.find((o) => o.id === id);
    if (target) {
      Object.assign(target, patch, { updatedAt: new Date().toISOString() });
    }
    const supabase = this.db();
    if (supabase) {
      await supabase
        .from("whatsapp_outbox")
        .update({
          ...(patch.status !== undefined ? { status: patch.status } : {}),
          ...(patch.attempts !== undefined ? { attempts: patch.attempts } : {}),
          ...(patch.nextRetryAt !== undefined ? { next_retry_at: patch.nextRetryAt } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq("id", id);
    }
  }

  async listPendingOutbox(accountId: string): Promise<WhatsAppOutboxRecord[]> {
    const now = new Date().toISOString();
    const list = this.memOutbox.get(accountId) || [];
    return list.filter(
      (o) => o.status === "pending" && (!o.nextRetryAt || o.nextRetryAt <= now),
    );
  }

  async recordEvent(
    accountId: string,
    eventType: string,
    payload: Record<string, unknown> = {},
  ): Promise<WhatsAppEventRecord> {
    const record: WhatsAppEventRecord = {
      id: randomUUID(),
      accountId,
      eventType,
      payload,
      createdAt: new Date().toISOString(),
    };
    const list = this.memEvents.get(accountId) || [];
    list.unshift(record);
    if (list.length > 50) list.length = 50;
    this.memEvents.set(accountId, list);

    const supabase = this.db();
    if (supabase) {
      const organizationId = await this.resolveOrganizationIdForAccount(
        accountId,
      );
      const { error } = await supabase.from("whatsapp_events").insert({
        id: record.id,
        organization_id: organizationId,
        account_id: record.accountId,
        event_type: record.eventType,
        payload: record.payload,
        created_at: record.createdAt,
      });
      if (error) {
        throw new AppError(500, "db_error", "Failed to record WhatsApp event");
      }
    }
    return record;
  }

  async listEvents(accountId: string, limit = 20): Promise<WhatsAppEventRecord[]> {
    const supabase = this.db();
    if (supabase) {
      const { data } = await supabase
        .from("whatsapp_events")
        .select("*")
        .eq("account_id", accountId)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (data) {
        return data.map((row) => ({
          id: String(row.id),
          accountId: String(row.account_id),
          eventType: String(row.event_type),
          payload: (row.payload as Record<string, unknown>) ?? {},
          createdAt: String(row.created_at),
        }));
      }
    }
    return (this.memEvents.get(accountId) || []).slice(0, limit);
  }

  async getAccountStats(accountId: string): Promise<{
    totalMessages: number;
    inboundCount: number;
    outboundCount: number;
    activeChats: number;
  }> {
    const [messages, chats] = await Promise.all([
      this.listMessages(accountId, undefined, { limit: 500 }),
      this.listChats(accountId, undefined, { limit: 500 }),
    ]);
    const inboundCount = messages.filter((m) => m.direction === "inbound").length;
    const outboundCount = messages.filter((m) => m.direction === "outbound").length;
    return {
      totalMessages: messages.length,
      inboundCount,
      outboundCount,
      activeChats: chats.length,
    };
  }

  private mapMessage(row: Record<string, unknown>): WhatsAppMessageRecord {
    return {
      id: String(row.id),
      ...(row.organization_id
        ? { organizationId: String(row.organization_id) }
        : {}),
      accountId: String(row.account_id),
      contactId: row.contact_id ? String(row.contact_id) : null,
      remoteJid: String(row.remote_jid),
      messageId: String(row.message_id),
      direction: row.direction as "inbound" | "outbound",
      messageType: String(row.message_type ?? "text"),
      content: row.content ? String(row.content) : null,
      mediaUrl: row.media_url ? String(row.media_url) : null,
      status: String(row.status ?? "pending"),
      timestamp: String(row.timestamp),
      ...(row.sent_at ? { sentAt: String(row.sent_at) } : {}),
      ...(row.delivered_at ? { deliveredAt: String(row.delivered_at) } : {}),
      ...(row.read_at ? { readAt: String(row.read_at) } : {}),
      ...(row.status_updated_at
        ? { statusUpdatedAt: String(row.status_updated_at) }
        : {}),
      ...(row.sender_jid ? { senderJid: String(row.sender_jid) } : {}),
      ...(row.sender_name ? { senderName: String(row.sender_name) } : {}),
      ...(row.quoted_message_id
        ? { quotedMessageId: String(row.quoted_message_id) }
        : {}),
      ...(row.quoted_content ? { quotedContent: String(row.quoted_content) } : {}),
      ...(row.is_edited !== undefined ? { isEdited: Boolean(row.is_edited) } : {}),
      ...(row.is_deleted !== undefined ? { isDeleted: Boolean(row.is_deleted) } : {}),
    };
  }

  private mapChat(row: Record<string, unknown>): WhatsAppChatRecord {
    return {
      id: String(row.id),
      ...(row.organization_id
        ? { organizationId: String(row.organization_id) }
        : {}),
      accountId: String(row.account_id),
      remoteJid: String(row.remote_jid),
      contactId: row.contact_id ? String(row.contact_id) : null,
      lastMessageId: row.last_message_id ? String(row.last_message_id) : null,
      lastMessageAt: row.last_message_at ? String(row.last_message_at) : null,
      unreadCount: Number(row.unread_count ?? 0),
      ...(row.assigned_user_id
        ? { assignedUserId: String(row.assigned_user_id) }
        : {}),
      ...(row.status
        ? {
            status: row.status as
              | "Open"
              | "Pending"
              | "Resolved"
              | "Closed"
              | "Archived",
          }
        : {}),
      ...(Array.isArray(row.labels)
        ? { labels: row.labels.map(String) }
        : {}),
      ...(row.chat_name ? { chatName: String(row.chat_name) } : {}),
      ...(row.is_group !== undefined ? { isGroup: Boolean(row.is_group) } : {}),
      ...(row.resolved_phone ? { resolvedPhone: String(row.resolved_phone) } : {}),
      ...(row.lid_jid ? { lidJid: String(row.lid_jid) } : {}),
      ...(row.priority
        ? { priority: row.priority as "Normal" | "High" | "Urgent" }
        : {}),
    };
  }

  private mapAccount(row: Record<string, unknown>): WhatsAppAccountRecord {
    return {
      id: String(row.id),
      ...(row.organization_id
        ? { organizationId: String(row.organization_id) }
        : {}),
      userId: String(row.user_id),
      name: String(row.name),
      phoneNumber: row.phone_number ? String(row.phone_number) : null,
      status: row.status as WhatsAppConnectionStatus,
      isDefault: Boolean(row.is_default),
      lastConnectedAt: row.last_connected_at ? String(row.last_connected_at) : null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }
}

export const whatsappRepository = new WhatsAppRepository();
