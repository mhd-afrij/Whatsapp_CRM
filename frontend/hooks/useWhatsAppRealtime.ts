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

type WhatsAppRealtimePayload<T extends keyof WhatsAppRealtimeHandlers> =
  NonNullable<WhatsAppRealtimeHandlers[T]> extends (
    payload: infer Payload,
  ) => void
    ? Payload
    : never;

type WhatsAppRealtimeBinding =
  | ["connect", () => void]
  | ["disconnect", () => void]
  | [
      "whatsapp:connection:status",
      NonNullable<WhatsAppRealtimeHandlers["onStatus"]>,
    ]
  | ["whatsapp:connection:qr", NonNullable<WhatsAppRealtimeHandlers["onQr"]>]
  | [
      "whatsapp:connection:error",
      NonNullable<WhatsAppRealtimeHandlers["onError"]>,
    ]
  | [
      "whatsapp:message:received" | "whatsapp:message:sent",
      NonNullable<WhatsAppRealtimeHandlers["onMessage"]>,
    ]
  | [
      "whatsapp:message:updated",
      NonNullable<WhatsAppRealtimeHandlers["onMessageUpdated"]>,
    ]
  | ["whatsapp:chat:updated", NonNullable<WhatsAppRealtimeHandlers["onChat"]>]
  | [
      "whatsapp:account:deleted",
      NonNullable<WhatsAppRealtimeHandlers["onAccountDeleted"]>,
    ]
  | [
      "whatsapp:account:created" | "whatsapp:account:updated",
      () => void,
    ];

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

    const bindings: WhatsAppRealtimeBinding[] = [
      ["connect", () => setIsConnected(true)],
      ["disconnect", () => setIsConnected(false)],
      [
        "whatsapp:connection:status",
        (payload: WhatsAppRealtimePayload<"onStatus">) =>
          handlersRef.current.onStatus?.(payload),
      ],
      [
        "whatsapp:connection:qr",
        (payload: WhatsAppRealtimePayload<"onQr">) =>
          handlersRef.current.onQr?.(payload),
      ],
      [
        "whatsapp:connection:error",
        (payload: WhatsAppRealtimePayload<"onError">) =>
          handlersRef.current.onError?.(payload),
      ],
      [
        "whatsapp:message:received",
        (payload: WhatsAppRealtimePayload<"onMessage">) =>
          handlersRef.current.onMessage?.(payload),
      ],
      [
        "whatsapp:message:sent",
        (payload: WhatsAppRealtimePayload<"onMessage">) =>
          handlersRef.current.onMessage?.(payload),
      ],
      [
        "whatsapp:message:updated",
        (payload: WhatsAppRealtimePayload<"onMessageUpdated">) =>
          handlersRef.current.onMessageUpdated?.(payload),
      ],
      [
        "whatsapp:chat:updated",
        (payload: WhatsAppRealtimePayload<"onChat">) =>
          handlersRef.current.onChat?.(payload),
      ],
      [
        "whatsapp:account:deleted",
        (payload: WhatsAppRealtimePayload<"onAccountDeleted">) =>
          handlersRef.current.onAccountDeleted?.(payload),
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
