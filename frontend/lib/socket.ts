import { io, type Socket } from "socket.io-client";

import { getStoredToken } from "./api";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ||
  "http://localhost:4000";

let socket: Socket | null = null;
let socketToken: string | null = null;

/**
 * The CRM access token is reused for Socket.IO. No second login is required.
 * Returns null when there is no session yet.
 */
export function getWhatsAppSocket(): Socket | null {
  if (typeof window === "undefined") return null;
  const token = getStoredToken();
  if (!token) return null;
  if (socket && socketToken === token) return socket;

  socket?.disconnect();
  socket = io(API_BASE, {
    auth: { token },
    withCredentials: true,
    transports: ["websocket", "polling"],
  });
  socketToken = token;
  return socket;
}

export function closeWhatsAppSocket(): void {
  socket?.disconnect();
  socket = null;
  socketToken = null;
}
