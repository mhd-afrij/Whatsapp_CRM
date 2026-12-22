import type {
  WhatsAppAccountRecord,
  WhatsAppChatRecord,
  WhatsAppMessageRecord,
} from "./whatsapp.types";

/**
 * Transport-agnostic WhatsApp provider interface so Baileys can be
 * swapped or paired with an official WhatsApp Cloud API provider later
 * without rewriting CRM workflows.
 */
export interface WhatsAppProvider {
  listAccountsForUser(userId: string): Promise<WhatsAppAccountRecord[]>;
  getAccountForUser(
    accountId: string,
    userId: string,
  ): Promise<WhatsAppAccountRecord | null>;
  connectAccount(
    accountId: string,
    userId: string,
  ): Promise<WhatsAppAccountRecord | null>;
  disconnectAccount(accountId: string, userId: string): Promise<boolean>;
  sendTextMessage(
    accountId: string,
    userId: string,
    to: string,
    text: string,
    options?: { idempotencyKey?: string; queueIfOffline?: boolean },
  ): Promise<WhatsAppMessageRecord>;
  listChats(accountId: string, userId: string): Promise<WhatsAppChatRecord[]>;
  listMessages(
    accountId: string,
    userId: string,
  ): Promise<WhatsAppMessageRecord[]>;
}
