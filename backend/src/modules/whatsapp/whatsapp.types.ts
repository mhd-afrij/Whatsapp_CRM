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
}

export interface WhatsAppChatRecord {
  id: string;
  accountId: string;
  remoteJid: string;
  contactId: string | null;
  lastMessageId: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
}
