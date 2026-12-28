export type WhatsAppConnectionStatus =
  | "DISCONNECTED"
  | "CONNECTING"
  | "QR_REQUIRED"
  | "CONNECTED"
  | "RECONNECTING"
  | "LOGGED_OUT"
  | "ERROR";

export interface WhatsAppAccountRecord {
  id: string;
  organizationId?: string;
  userId: string;
  name: string;
  phoneNumber: string | null;
  status: WhatsAppConnectionStatus;
  isDefault: boolean;
  lastConnectedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WhatsAppMessageRecord {
  id: string;
  organizationId?: string;
  accountId: string;
  contactId: string | null;
  remoteJid: string;
  messageId: string;
  direction: "inbound" | "outbound";
  messageType: string;
  content: string | null;
  mediaUrl: string | null;
  status: string;
  timestamp: string;
  sentAt?: string | null;
  deliveredAt?: string | null;
  readAt?: string | null;
  statusUpdatedAt?: string | null;
  senderJid?: string | null;
  senderName?: string | null;
  quotedMessageId?: string | null;
  quotedContent?: string | null;
  isEdited?: boolean;
  isDeleted?: boolean;
}

export interface WhatsAppChatRecord {
  id: string;
  organizationId?: string;
  accountId: string;
  remoteJid: string;
  contactId: string | null;
  lastMessageId: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
  assignedUserId?: string | null;
  status?: "Open" | "Pending" | "Resolved" | "Closed" | "Archived";
  labels?: string[];
  chatName?: string | null;
  isGroup?: boolean;
  resolvedPhone?: string | null;
  lidJid?: string | null;
  priority?: "Normal" | "High" | "Urgent";
}

export interface WhatsAppChatNoteRecord {
  id: string;
  chatId: string;
  authorId: string;
  authorName: string;
  content: string;
  createdAt: string;
}

export interface WhatsAppSavedReplyRecord {
  id: string;
  title: string;
  shortcut: string;
  content: string;
  createdAt: string;
}

export interface WhatsAppMediaRecord {
  id: string;
  organizationId?: string;
  accountId: string;
  chatId?: string;
  messageId?: string;
  userId: string;
  fileName: string;
  mimeType: string;
  size: number;
  storagePath: string;
  status: "ready" | "pending" | "failed";
  createdAt: string;
}
