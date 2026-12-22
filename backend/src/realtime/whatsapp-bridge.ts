import type { Server as SocketServer } from "socket.io";

import { whatsappManager } from "../modules/whatsapp/whatsapp.manager";

export const FORWARDED_WHATSAPP_EVENTS = [
  "whatsapp:connection:status",
  "whatsapp:connection:qr",
  "whatsapp:connection:error",
  "whatsapp:message:received",
  "whatsapp:message:sent",
  "whatsapp:message:updated",
  "whatsapp:chat:updated",
  "whatsapp:conversation:assigned",
  "whatsapp:account:created",
  "whatsapp:account:updated",
  "whatsapp:account:deleted",
  "whatsapp:account:disconnected",
] as const;

export function userRoom(userId: string): string {
  return `user:${userId}`;
}

let attached = false;

/**
 * Forwards manager events only to the owning user's room. The manager never
 * emits credentials, Signal keys or encryption material in these payloads.
 */
export function attachWhatsAppBridge(io: SocketServer): void {
  if (attached) return;
  attached = true;

  for (const event of FORWARDED_WHATSAPP_EVENTS) {
    whatsappManager.on(event, (payload: Record<string, unknown>) => {
      const userId = payload?.userId;
      if (typeof userId !== "string" || !userId) return;
      const safePayload = { ...payload };
      delete safePayload.userId;
      io.to(userRoom(userId)).emit(event, safePayload);
    });
  }
}
