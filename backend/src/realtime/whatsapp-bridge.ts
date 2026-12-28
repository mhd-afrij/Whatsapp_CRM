import type { Server as SocketServer } from "socket.io";

import { DEFAULT_ORGANIZATION_ID } from "../modules/settings/settings.service";
import { whatsappManager } from "../modules/whatsapp/whatsapp.manager";
import { whatsappRepository } from "../modules/whatsapp/whatsapp.repository";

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

export function orgRoom(organizationId: string): string {
  return `org:${organizationId}`;
}

let attached = false;

/**
 * Forwards manager events to the owning user's room, and broadcasts non-QR
 * workspace-shared default account events to the organization room so all
 * team members receive real-time inbox and status updates.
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

      if (event !== "whatsapp:connection:qr" && typeof payload.accountId === "string") {
        void whatsappRepository
          .findAccount(payload.accountId, userId)
          .then(async (account) => {
            if (account && (await whatsappRepository.isSharedWorkspaceDefault(account))) {
              io.to(orgRoom(account.organizationId ?? DEFAULT_ORGANIZATION_ID)).emit(
                event,
                safePayload,
              );
            }
          })
          .catch(() => {});
      }
    });
  }
}
