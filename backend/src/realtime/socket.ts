import type { Server as HttpServer } from "node:http";

import { Server as SocketServer, type Socket } from "socket.io";

import { env } from "../config/env";
import { authenticateRawToken } from "../modules/auth/authenticate";
import { DEFAULT_ORGANIZATION_ID } from "../modules/settings/settings.service";
import {
  attachWhatsAppBridge,
  orgRoom,
  userRoom,
} from "./whatsapp-bridge";

let ioInstance: SocketServer | undefined;

function cookieToken(cookieHeader: string | undefined): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === "crm_session") return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

function handshakeToken(socket: Socket): string | undefined {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === "string" && authToken) return authToken;
  return cookieToken(socket.handshake.headers.cookie);
}

export function createSocketServer(httpServer: HttpServer): SocketServer {
  const io = new SocketServer(httpServer, {
    cors: {
      origin: env.SOCKET_IO_CORS_ORIGIN,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const session = await authenticateRawToken(handshakeToken(socket));
      // The client-provided user id is never trusted; it is taken from the
      // verified token only.
      socket.data.userId = session.user.id;
      next();
    } catch {
      next(new Error("unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    const userId = socket.data.userId;
    if (typeof userId !== "string" || !userId) {
      socket.disconnect(true);
      return;
    }
    socket.join(userRoom(userId));
    socket.join(orgRoom(DEFAULT_ORGANIZATION_ID));
  });

  ioInstance = io;
  attachWhatsAppBridge(io);
  return io;
}

export function isSocketIoConfigured(): boolean {
  return Boolean(ioInstance);
}

export function emitToUser(
  userId: string,
  event: string,
  payload: unknown,
): void {
  ioInstance?.to(userRoom(userId)).emit(event, payload);
}

export function emitToOrg(
  orgId: string,
  event: string,
  payload: unknown,
): void {
  ioInstance?.to(orgRoom(orgId)).emit(event, payload);
}

export function emitCrmEvent(event: string, payload: unknown): void {
  ioInstance?.emit(event, payload);
}
