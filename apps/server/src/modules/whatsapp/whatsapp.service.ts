import { Client, LocalAuth, Message } from "whatsapp-web.js";
import qrcode from "qrcode";
import { env } from "../../config/env";
import { getSupabaseAdminClient, isSupabaseAdminConfigured } from "../../config/supabase";

export type WhatsAppConnectionStatus = "disconnected" | "connecting" | "connected" | "disconnecting";

export interface WhatsAppSession {
  id: string;
  sessionData: string;
  updatedAt: Date;
  expiresAt: Date;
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

export class WhatsAppService {
  private client: Client | null = null;
  private status: WhatsAppConnectionStatus = "disconnected";
  private qrCode: string | null = null;
  private pendingMessageIds: Set<string> = new Set();
  private reconnectTimer: NodeJS.Timeout | null = null;
  private disconnectTimeout: NodeJS.Timeout | null = null;
  private onConnectionChangeCallbacks: ((status: WhatsAppConnectionStatus) => void)[] = [];
  private onMessageCallbacks: ((msg: WhatsAppMessage) => void)[] = [];
  private onMediaCallbacks: ((msg: WhatsAppMessage & { data: Buffer; mimeType: string }) => void)[] = [];

  constructor() {
    this.initializeClient();
  }

  private initializeClient(): void {
    const supabase = isSupabaseAdminConfigured() ? getSupabaseAdminClient() : null;

    if (supabase) {
      this.restoreSessionFromSupabase(supabase).then(() => {
        if (this.client && (this.client as any)?.info) {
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

  private async restoreSessionFromSupabase(supabase: any): Promise<boolean> {
    try {
      const { data } = await supabase
        .from("whatsapp_sessions")
        .select("*")
        .single();

      if (data && data.sessionData && data.expiresAt > new Date()) {
        const session: any = JSON.parse(data.sessionData);
        this.client = new Client({
          authStrategy: new LocalAuth({
            clientId: "whatsapp-crm",
          }),
          puppeteer: { headless: true },
        });

        // @ts-ignore - whatsapp-web.js sets properties dynamically
        this.client._options = session.options;
        // @ts-ignore
        this.client._authInfo = session.authInfo;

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

  private startFreshAuth(): void {
    this.status = "connecting";
    this.notifyStatusChange();

    this.client = new Client({
      authStrategy: new LocalAuth({
        clientId: "whatsapp-crm",
        dataPath: ".wauth",
      }),
      puppeteer: { headless: true },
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
    this.client.on("session_ready", (session: any) => console.log("Session ready", session));
    this.client.on("no_qr", () => console.log("No QR available"));
    this.client.on("authenticated", (session: any) => console.log("Authenticated", session));
    this.client.on("auth_failure", (msg: Message) => console.error("Auth failure", msg));
    this.client.on("ready", () => console.log("Client is ready!"));

    this.client.initialize();
  }

  private async saveSessionToSupabase(): Promise<void> {
    if (!isSupabaseAdminConfigured() || !this.client) return;

    try {
      const sessionData: any = this.client?.info ? JSON.stringify(this.client.info) : null;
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
    // @ts-ignore - qrcode callback signature
    qrcode.toDataURL(qr, (err: any, data: string) => {
      if (err) {
        console.error("QR code generation error:", err);
        this.qrCode = null;
      } else {
        this.qrCode = data;
      }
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

    if ((msg as any).hasMedia && (msg as any).mediaUrl) {
      msgData.mediaUrl = (msg as any).mediaUrl;
    }
    if ((msg as any).caption) {
      msgData.caption = (msg as any).caption;
    }

    this.pendingMessageIds.add(msgData.id);
    this.onMessageCallbacks.forEach((cb) => cb(msgData));

    if ((msg as any).hasMedia) {
      msg.downloadMedia().then((file: any) => {
        const mediaMsg: WhatsAppMessage & { data: Buffer; mimeType: string } = {
          ...msgData,
          data: file.data,
          mimeType: file.mimetype,
        };
        this.onMediaCallbacks.forEach((cb) => cb(mediaMsg));
      }).catch((err: any) => {
        console.error("Failed to download media:", err);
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

  async sendMessage(phone: string, text: string): Promise<boolean> {
    if (this.status !== "connected" || !this.client) {
      console.error("WhatsApp not connected");
      return false;
    }

    try {
      const cleanPhone = phone.replace(/\D/g, "");
      const recipient = cleanPhone.includes("@c.us") ? phone : `${phone}@c.us`;
      // @ts-ignore
      await this.client.sendMessage(recipient, text);
      return true;
    } catch (error) {
      console.error("Failed to send message:", error);
      return false;
    }
  }

  async sendMedia(phone: string, media: Buffer, mimeType: string, caption?: string): Promise<boolean> {
    if (this.status !== "connected" || !this.client) {
      console.error("WhatsApp not connected");
      return false;
    }

    try {
      const cleanPhone = phone.replace(/\D/g, "");
      const recipient = cleanPhone.includes("@c.us") ? phone : `${phone}@c.us`;
      // @ts-ignore
      await this.client.sendMessage(recipient, media, { caption, ptt: false });
      return true;
    } catch (error) {
      console.error("Failed to send media:", error);
      return false;
    }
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

  scheduleReconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.reconnectTimer = setTimeout(() => {
      console.log("Attempting WhatsApp reconnection...");
      if (this.client && (this.client as any)?.["_options"]) {
        this.client.initialize();
      }
    }, 5000);
  }

  scheduleAutoReconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }
    this.reconnectTimer = setTimeout(() => {
      this.forceReconnect();
    }, 300000);
  }

  forceReconnect(): void {
    console.log("Forcing WhatsApp reconnection...");
    if (this.client) {
      this.client.destroy();
    }
    this.initializeClient();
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

  resetDisconnectWatchdog(): void {
    if (this.disconnectTimeout) {
      clearTimeout(this.disconnectTimeout);
      this.disconnectTimeout = null;
    }
  }

  notifyAdminsOfProlongedDisconnect(): void {
    console.log("WhatsApp connection lost for 5+ minutes - administrators should be notified");
  }

  private notifyStatusChange(): void {
    this.onConnectionChangeCallbacks.forEach((cb) => cb(this.status));
  }

  destroy(): void {
    if (this.client) {
      this.client.destroy();
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }
    if (this.disconnectTimeout) {
      clearTimeout(this.disconnectTimeout);
    }
  }
}

export const whatsAppService = new WhatsAppService();