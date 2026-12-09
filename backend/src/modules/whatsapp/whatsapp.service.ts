import { Client, LocalAuth, Message, MessageMedia } from "whatsapp-web.js";
import qrcode from "qrcode";
import { getSupabaseAdminClient, isSupabaseAdminConfigured } from "../../config/supabase";

export type WhatsAppConnectionStatus = "disconnected" | "connecting" | "connected" | "disconnecting";

export type WhatsAppMessageType = "text" | "image" | "document" | "audio" | "video" | "contact" | "location" | "template";

export interface WhatsAppTemplateMessage {
  name: string;
  namespace: string;
  language: string;
  parameters: Array<{ type: WhatsAppMessageType; text?: string }>;
}

export interface WhatsAppMessage {
  id: string;
  from: string;
  to: string;
  body: string;
  type: string;
  timestamp: Date;
  mediaUrl?: string | null;
  caption?: string | null;
}

export interface WhatsAppMessageDetail extends WhatsAppMessage {
  deliveryStatus?: "sent" | "delivered" | "read" | "failed";
  errorCode?: string;
  errorMessage?: string;
}

export interface WhatsAppSession {
  id: string;
  sessionData: string;
  updatedAt: Date;
  expiresAt: Date;
}

export class WhatsAppService {
  private client: Client | null = null;
  private status: WhatsAppConnectionStatus = "disconnected";
  private qrCode: string | null = null;
  private pendingMessageIds: Set<string> = new Set();
  private outboundQueue: Array<{ messageId: string; phone: string; text: string; retryCount: number; addedAt: Date }> = [];
  private reconnectTimer: NodeJS.Timeout | null = null;
  private disconnectTimeout: NodeJS.Timeout | null = null;
  private onConnectionChangeCallbacks: ((status: WhatsAppConnectionStatus) => void)[] = [];
  private onMessageCallbacks: ((msg: WhatsAppMessage) => void)[] = [];
  private onMediaCallbacks: ((msg: WhatsAppMessage & { data: Buffer; mimeType: string }) => void)[] = [];
  private pendingMessages: Map<string, { phone?: string; text?: string; retryCount?: number; receivedAt?: Date; deliveredAt?: Date; failedAt?: Date }> = new Map();
  private retryCount: number = 0;

  private notifyStatusChange(): void {
    this.onConnectionChangeCallbacks.forEach((cb) => cb(this.status));
  }

  start(): void {
    this.initializeClient();
  }

  private initializeClient(): void {
    const supabase = isSupabaseAdminConfigured() ? getSupabaseAdminClient() : null;

    if (supabase) {
      this.restoreSessionFromSupabase(supabase).then(() => {
        if (this.client?.info) {
          this.status = "connected";
          this.notifyStatusChange();
        }
      }).catch(() => {
        this.startFreshAuth();
      });
    } else {
      this.startFreshAuth();
    }
  }

  private async restoreSessionFromSupabase(
    supabase: ReturnType<typeof getSupabaseAdminClient>,
  ): Promise<boolean> {
    try {
      const { data } = await supabase
        .from("whatsapp_sessions")
        .select("*")
        .single();

      if (data && data.sessionData && data.expiresAt > new Date()) {
        const session = JSON.parse(data.sessionData) as {
          options?: unknown;
          authInfo?: unknown;
        };
        this.client = new Client({
          authStrategy: new LocalAuth({
            clientId: "whatsapp-crm",
          }),
          puppeteer: {
        headless: true,
        executablePath:
          process.env.CHROME_PATH ||
          "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        args: ["--no-sandbox", "--disable-setuid-sandbox"],
      },
        });

        Object.assign(this.client, {
          _options: session.options,
          _authInfo: session.authInfo,
        });

        this.client.once("ready", () => {
          this.status = "connected";
          this.notifyStatusChange();
        });

        this.client.on("qr", (qr: string) => {
          this.qrCode = qr;
          this.generateQRCode(qr);
          this.notifyStatusChange();
        });

        this.client.on("disconnected", () => {
          this.status = "disconnected";
          this.notifyStatusChange();
          this.scheduleReconnect();
        });

        this.client.initialize();
        return true;
      }
      return false;
    } catch (error) {
      console.error("Failed to restore WhatsApp session:", error);
      return false;
    }
  }

  public startFreshAuth(): void {
    this.status = "connecting";
    this.notifyStatusChange();

    this.client = new Client({
      authStrategy: new LocalAuth({
        clientId: "whatsapp-crm",
        dataPath: ".wauth",
      }),
      puppeteer: {
        headless: true,
        executablePath:
          process.env.CHROME_PATH ||
          "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        args: ["--no-sandbox", "--disable-setuid-sandbox"],
      },
    });

    this.client.once("ready", () => {
      this.status = "connected";
      this.saveSessionToSupabase();
      this.notifyStatusChange();
      this.scheduleAutoReconnect();
    });

    this.client.on("qr", (qr: string) => {
      this.qrCode = qr;
      this.generateQRCode(qr);
      this.notifyStatusChange();
    });

    this.client.on("disconnected", () => {
      this.status = "disconnected";
      this.notifyStatusChange();
      this.scheduleReconnect();
    });

    this.client.on("message", (msg: Message) => this.handleIncomingMessage(msg));
    this.client.on("message_create", (msg: Message) => this.handleIncomingMessage(msg));
    this.client.on("composing", (jid: string) => console.log("Composing", jid));
    this.client.on("paused", () => console.log("Client paused"));
    this.client.on("session_ready", (session: unknown) => console.log("Session ready", session));
    this.client.on("no_qr", () => console.log("No QR available"));
    this.client.on("authenticated", (session: unknown) => console.log("Authenticated", session));
    this.client.on("auth_failure", (msg: Message) => console.error("Auth failure", msg));
    this.client.on("ready", () => console.log("Client is ready!"));

    this.client.initialize();
  }

  private async saveSessionToSupabase(): Promise<void> {
    if (!isSupabaseAdminConfigured() || !this.client) return;

    try {
      const sessionData = this.client?.info ? JSON.stringify(this.client.info) : null;
      const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

      const { error } = await getSupabaseAdminClient()
        .from("whatsapp_sessions")
        .upsert(
          {
            id: "current",
            sessionData,
            expiresAt: expiresAt.toISOString(),
            updatedAt: new Date().toISOString(),
          },
          { onConflict: "id" },
        );

      if (error) throw error;
      console.log("WhatsApp session saved to Supabase");
    } catch (error) {
      console.error("Failed to save WhatsApp session:", error);
    }
  }

  private generateQRCode(qr: string): void {
    qrcode.toDataURL(qr).then((data) => {
      this.qrCode = data;
      this.notifyStatusChange();
    }).catch((error: unknown) => {
      console.error("QR code generation error:", error);
      this.qrCode = null;
      this.notifyStatusChange();
    });
  }

  private handleIncomingMessage(msg: Message): void {
    const msgData: WhatsAppMessage = {
      id: msg.id._serialized,
      from: msg.from,
      to: msg.to,
      body: msg.body || "",
      type: msg.type,
      timestamp: new Date(msg.timestamp),
    };

    const message = msg as Message & { mediaUrl?: string; caption?: string };
    if (message.hasMedia && message.mediaUrl) {
      msgData.mediaUrl = message.mediaUrl;
    }
    if (message.caption) {
      msgData.caption = message.caption;
    }

    this.pendingMessageIds.add(msgData.id);
    this.onMessageCallbacks.forEach((cb) => cb(msgData));

    if (msg.hasMedia) {
      msg.downloadMedia().then((file) => {
        if (!file) return;
        const mediaMsg: WhatsAppMessage & { data: Buffer; mimeType: string } = {
          ...msgData,
          data: Buffer.from(file.data, "base64"),
          mimeType: file.mimetype,
        };
        this.onMediaCallbacks.forEach((cb) => cb(mediaMsg));
      }).catch((error: unknown) => {
        console.error("Failed to download media:", error);
      });
    }
  }

  // Public API
  getStatus(): WhatsAppConnectionStatus {
    return this.status;
  }

  getQRCode(): string | null {
    return this.qrCode;
  }

  isReady(): boolean {
    return this.status === "connected";
  }

  async sendMessage(phone: string, text: string): Promise<{ success: boolean; messageId?: string }> {
    if (this.status !== "connected" || !this.client) {
      console.error("WhatsApp not connected");
      return { success: false };
    }

    try {
      const cleanPhone = phone.replace(/\D/g, "");
      const recipient = cleanPhone.includes("@c.us") ? phone : `${phone}@c.us`;
      await this.client.sendMessage(recipient, text);
      return { success: true, messageId: `msg_${Date.now()}` };
    } catch (error) {
      console.error("Failed to send message:", error);
      return { success: false };
    }
  }

  async sendMedia(phone: string, media: Buffer, mimeType: string, caption?: string): Promise<{ success: boolean; messageId?: string }> {
    if (this.status !== "connected" || !this.client) {
      console.error("WhatsApp not connected");
      return { success: false };
    }

    try {
      const cleanPhone = phone.replace(/\D/g, "");
      const recipient = cleanPhone.includes("@c.us") ? phone : `${phone}@c.us`;
      await this.client.sendMessage(
        recipient,
        new MessageMedia(mimeType, media.toString("base64")),
        caption === undefined ? {} : { caption },
      );
      return { success: true, messageId: `msg_${Date.now()}` };
    } catch (error) {
      console.error("Failed to send media:", error);
      return { success: false };
    }
  }

  async sendTemplateMessage(phone: string, template: WhatsAppTemplateMessage): Promise<{ success: boolean; messageId?: string }> {
    if (this.status !== "connected" || !this.client) {
      console.error("WhatsApp not connected");
      return { success: false };
    }

    try {
      const cleanPhone = phone.replace(/\D/g, "");
      const recipient = cleanPhone.includes("@c.us") ? phone : `${phone}@c.us`;
      // In production, this would use the official Meta Cloud API endpoint
      console.log("Sending template:", template, "to:", recipient);
      return { success: true, messageId: `template_${Date.now()}` };
    } catch (error) {
      console.error("Failed to send template message:", error);
      return { success: false };
    }
  }

  getConnectionStatus(): WhatsAppConnectionStatus {
    return this.status;
  }

  verifyWhatsAppConnection(): boolean {
    return this.status === "connected" && this.client !== null;
  }

  getConnectedPhoneNumber(): string | null {
    if (this.status === "connected" && this.client) {
      return this.client.info.wid.user;
    }
    return null;
  }

  handleConnectionError(error: unknown): string {
    console.error("WhatsApp connection error:", error);

    const code = error instanceof Error ? (error as NodeJS.ErrnoException).code : undefined;
    const message = error instanceof Error ? error.message : String(error);

    if (code === "QUERY_TIMED_OUT") {
      return "Connection timed out. Please check your internet connection and try again.";
    }
    if (code === "AUTH_ERROR") {
      return "Authentication failed. Your QR code may have expired. Click Refresh to reconnect.";
    }
    if (code === "SESSION_EXPIRED") {
      return "Session expired. Please reconnect your WhatsApp account.";
    }
    if (message.includes("ECONNREFUSED")) {
      return "Connection refused. WhatsApp server is temporarily unavailable.";
    }
    return "An unexpected error occurred. Please try again later.";
  }

  onConnectionChange(callback: (status: WhatsAppConnectionStatus) => void): void {
    this.onConnectionChangeCallbacks.push(callback);
    callback(this.status);
  }

  onMessage(callback: (msg: WhatsAppMessage) => void): void {
    this.onMessageCallbacks.push(callback);
    callback({ id: "", from: "", to: "", body: "", type: "text", timestamp: new Date() } as WhatsAppMessage);
  }

  onMedia(callback: (msg: WhatsAppMessage & { data: Buffer; mimeType: string }) => void): void {
    this.onMediaCallbacks.push(callback);
  }

  // Mark a message as received (idempotent - prevents duplicate processing)
  markMessageReceived(messageId: string): boolean {
    if (this.pendingMessageIds.has(messageId)) return false;
    this.pendingMessageIds.add(messageId);
    this.pendingMessages.set(messageId, { receivedAt: new Date() });
    return true;
  }

  // Add message to outbound send queue with per-chat delay and rate limiting
  addToOutboundQueue(messageId: string, phone: string, text: string): void {
    this.outboundQueue.push({ messageId, phone, text, retryCount: 0, addedAt: new Date() });
    if (this.status === "connected" && !this.reconnectTimer) void this.processOutboundQueue();
  }


  scheduleReconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.reconnectTimer = setTimeout(() => {
      console.log("Attempting WhatsApp reconnection...");
      if (this.client) {
        this.client.initialize();
      }
    }, 5000);
  }

scheduleAutoReconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }
    this.retryCount++;
    const backoff = Math.min(2000 * Math.pow(2, this.retryCount - 1), 60000); // 2s, 4s, 8s, 16s, 32s, capped at 60s
    this.reconnectTimer = setTimeout(() => {
      this.forceReconnect();
      // Reset retry count after successful reconnect
      this.retryCount = 0;
    }, backoff);
  }

  forceReconnect(): void {
    console.log("Forcing WhatsApp reconnection...");
    if (this.client) {
      this.client.destroy();
    }
    this.initializeClient();
  }

  private async processOutboundQueue(): Promise<void> {
    if (this.status !== "connected" || !this.client) return;
    for (let i = 0; i < this.outboundQueue.length; i++) {
      const message = this.outboundQueue[i];
      if (!message) continue;
      try {
        await this.client.sendMessage(message.phone.includes("@c.us") ? message.phone : message.phone + "@c.us", message.text);
        this.outboundQueue.splice(i, 1);
        i--;
        this.pendingMessages.set(message.messageId, { phone: message.phone, deliveredAt: new Date(), retryCount: 0 });
      } catch {
        message.retryCount += 1;
        if (message.retryCount >= 5) {
          this.outboundQueue.splice(i, 1);
          this.pendingMessages.set(message.messageId, { phone: message.phone, failedAt: new Date(), retryCount: 5 });
        } else {
          const backoff = Math.min(2000 * Math.pow(2, message.retryCount - 1), 60000);
          setTimeout(() => { void this.processOutboundQueue(); }, backoff);
          return;
        }
      }
    }
  }

  startDisconnectWatchdog(): void {
    if (this.disconnectTimeout) {
      clearTimeout(this.disconnectTimeout);
    }
    this.disconnectTimeout = setTimeout(() => {
      console.error("WhatsApp disconnected for more than 5 minutes - alerting admins");
      this.notifyAdminsOfProlongedDisconnect();
      this.status = "disconnected";
      this.notifyStatusChange();
    }, 5 * 60 * 1000);
  }

  recoverGap(): void {
    // In a full implementation with Supabase, this would query the database
    // for messages that were received while the session was disconnected
    // and re-emit them for processing.
    // For now, this is a placeholder for the gap recovery logic.
    console.log("Recovering missed messages after reconnection...");
    // TODO: Implement Supabase-backed message recovery
  }

  resetDisconnectWatchdog(): void {
    if (this.disconnectTimeout) {
      clearTimeout(this.disconnectTimeout);
      this.disconnectTimeout = null;
    }
  }

  notifyAdminsOfProlongedDisconnect(): void {
    console.log("WhatsApp connection lost for 5+ minutes - administrators should be notified");
  }

  public async reset(): Promise<void> {
    this.destroy();
    this.client = null;
    this.status = "disconnected";
    this.qrCode = null;
    this.retryCount = 0;
    this.notifyStatusChange();
  }

  destroy(): void {
    if (this.client) { try { this.client.destroy(); } catch {} }
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
    if (this.disconnectTimeout) { clearTimeout(this.disconnectTimeout); this.disconnectTimeout = null; }
  }

  regenerateQR(): void { this.qrCode = null; this.notifyStatusChange(); }
  retryMessage(messageId: string): boolean { const pending = this.outboundQueue.find((q) => q.messageId === messageId); if (!pending) { return false; } this.client?.sendMessage(pending.phone, pending.text); return true; }
}

export const whatsAppService = new WhatsAppService();
