"use client";

import { useEffect, useRef, useState } from "react";

import { getWhatsAppSocket } from "@/lib/socket";

export interface RealtimeMessage {
  id: string;
  accountId: string;
  remoteJid: string;
  messageId: string;
  direction: string;
  messageType: string;
  content: string | null;
  mediaUrl: string | null;
  status: string;
  timestamp: string;
}

export interface RealtimeChat {
  id: string;
  accountId: string;
  remoteJid: string;
  contactId: string | null;
  lastMessageId: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
}

export interface WhatsAppRealtimeHandlers {
  onStatus?: (payload: {
    accountId: string;
    status: string;
    phoneNumber?: string | null;
  }) => void;
  onQr?: (payload: {
    accountId: string;
    qr: string | null;
    expiresAt: string | null;
  }) => void;
  onError?: (payload: { accountId: string; error: string }) => void;
  onMessage?: (payload: {
    accountId: string;
    message: RealtimeMessage;
  }) => void;
  onMessageUpdated?: (payload: {
    accountId: string;
    message: RealtimeMessage;
  }) => void;
  onChat?: (payload: { accountId: string; chat: RealtimeChat }) => void;
  onAccountDeleted?: (payload: { accountId: string }) => void;
  onAccountsChanged?: () => void;
}

/**
 * Subscribes to the authenticated WhatsApp room. Listeners are removed on
 * unmount and whenever the socket instance changes.
 */
export function useWhatsAppRealtime(
  handlers: WhatsAppRealtimeHandlers,
): boolean {
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  });
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    const socket = getWhatsAppSocket();
    if (!socket) return;

    const bindings: Array<[string, (...args: unknown[]) => void]> = [
      ["connect", () => setIsConnected(true)],
      ["disconnect", () => setIsConnected(false)],
      [
        "whatsapp:connection:status",
        (payload) => handlersRef.current.onStatus?.(payload),
      ],
      [
        "whatsapp:connection:qr",
        (payload) => handlersRef.current.onQr?.(payload),
      ],
      [
        "whatsapp:connection:error",
        (payload) => handlersRef.current.onError?.(payload),
      ],
      [
        "whatsapp:message:received",
        (payload) => handlersRef.current.onMessage?.(payload),
      ],
      [
        "whatsapp:message:sent",
        (payload) => handlersRef.current.onMessage?.(payload),
      ],
      [
        "whatsapp:message:updated",
        (payload) => handlersRef.current.onMessageUpdated?.(payload),
      ],
      [
        "whatsapp:chat:updated",
        (payload) => handlersRef.current.onChat?.(payload),
      ],
      [
        "whatsapp:account:deleted",
        (payload) => handlersRef.current.onAccountDeleted?.(payload),
      ],
      [
        "whatsapp:account:created",
        () => handlersRef.current.onAccountsChanged?.(),
      ],
      [
        "whatsapp:account:updated",
        () => handlersRef.current.onAccountsChanged?.(),
      ],
    ];

    for (const [event, handler] of bindings) socket.on(event, handler);
    queueMicrotask(() => setIsConnected(socket.connected));

    return () => {
      for (const [event, handler] of bindings) socket.off(event, handler);
    };
  }, []);

  return isConnected;
}
