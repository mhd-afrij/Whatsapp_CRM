import { getSupabaseAdminClient, isSupabaseAdminConfigured } from "../../config/supabase";
import type {
  WhatsAppAccountRecord,
  WhatsAppChatRecord,
  WhatsAppConnectionStatus,
  WhatsAppMessageRecord,
} from "./whatsapp.types";

export interface WhatsAppSessionRow {
  encrypted: string;
  version: number;
}

export class WhatsAppRepository {
  private memAccounts = new Map<string, WhatsAppAccountRecord>();
  private memSessions = new Map<string, WhatsAppSessionRow>();
  private memMessages = new Map<string, WhatsAppMessageRecord[]>();
  private memChats = new Map<string, WhatsAppChatRecord[]>();

  private db() {
    return isSupabaseAdminConfigured() ? getSupabaseAdminClient() : null;
  }

  async listAccounts(userId: string): Promise<WhatsAppAccountRecord[]> {
    const supabase = this.db();
    if (supabase) {
      const { data, error } = await supabase
        .from("whatsapp_accounts")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: true });
      if (!error && data) return data.map(this.mapAccount);
    }
    return Array.from(this.memAccounts.values()).filter((a) => a.userId === userId);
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

  async createAccount(account: WhatsAppAccountRecord): Promise<WhatsAppAccountRecord> {
    this.memAccounts.set(account.id, account);
    const supabase = this.db();
    if (supabase) {
      await supabase.from("whatsapp_accounts").upsert({
        id: account.id,
        user_id: account.userId,
        name: account.name,
        phone_number: account.phoneNumber,
        status: account.status,
        is_default: account.isDefault,
        last_connected_at: account.lastConnectedAt,
        created_at: account.createdAt,
        updated_at: account.updatedAt,
      });
    }
    return account;
  }

  async findAccount(accountId: string, userId: string): Promise<WhatsAppAccountRecord | null> {
    const accounts = await this.listAccounts(userId);
    return accounts.find((a) => a.id === accountId) || null;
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
    const existing = await this.findAccount(accountId, userId);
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
      const existing = await this.findAccount(accountId, userId);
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
      await supabase.from("whatsapp_sessions").upsert(
        {
          account_id: accountId,
          encrypted_credentials: encrypted,
          encryption_version: version,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "account_id" },
      );
    }
  }

  async deleteSession(accountId: string): Promise<void> {
    this.memSessions.delete(accountId);
    const supabase = this.db();
    if (supabase) {
      await supabase.from("whatsapp_sessions").delete().eq("account_id", accountId);
    }
  }

  async findContactIdByPhone(_phone: string): Promise<string | null> {
    return null;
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
      await supabase.from("whatsapp_messages").upsert(
        {
          id: msg.id,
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
        },
        { onConflict: "account_id,message_id" },
      );
    }
    return true;
  }

  async updateMessage(
    accountId: string,
    id: string,
    updates: Partial<Pick<WhatsAppMessageRecord, "messageId" | "status" | "content" | "mediaUrl">>,
  ): Promise<WhatsAppMessageRecord | null> {
    const list = this.memMessages.get(accountId) || [];
    const target = list.find((m) => m.id === id || m.messageId === id);
    if (!target) return null;
    Object.assign(target, updates);
    const supabase = this.db();
    if (supabase) {
      await supabase
        .from("whatsapp_messages")
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq("account_id", accountId)
        .eq("id", target.id);
    }
    return target;
  }

  async updateMessageStatus(
    accountId: string,
    messageId: string,
    status: string,
  ): Promise<WhatsAppMessageRecord | null> {
    return this.updateMessage(accountId, messageId, { status });
  }

  async listMessages(accountId: string, _userId?: string): Promise<WhatsAppMessageRecord[]> {
    return this.memMessages.get(accountId) || [];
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
    },
  ): Promise<WhatsAppChatRecord> {
    const list = this.memChats.get(accountId) || [];
    let chat = list.find((c) => c.remoteJid === remoteJid);
    if (!chat) {
      chat = {
        id: crypto.randomUUID(),
        accountId,
        remoteJid,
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
    if (updates.resetUnread) chat.unreadCount = 0;
    else if (updates.unreadDelta !== undefined) {
      chat.unreadCount = Math.max(0, chat.unreadCount + updates.unreadDelta);
    } else if (updates.incrementUnread) chat.unreadCount += 1;
    return chat;
  }

  async listChats(accountId: string, _userId?: string): Promise<WhatsAppChatRecord[]> {
    return this.memChats.get(accountId) || [];
  }

  private mapAccount(row: Record<string, unknown>): WhatsAppAccountRecord {
    return {
      id: String(row.id),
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
