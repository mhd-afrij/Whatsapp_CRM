import type { Server as HttpServer } from "node:http";

import { Server as SocketServer } from "socket.io";

import { env } from "../config/env";

let ioInstance: SocketServer | undefined;

export function createSocketServer(httpServer: HttpServer): SocketServer {
  ioInstance = new SocketServer(httpServer, {
    cors: {
      origin: env.SOCKET_IO_CORS_ORIGIN,
      credentials: true,
    },
  });

  return ioInstance;
}

export function isSocketIoConfigured(): boolean {
  return Boolean(ioInstance);
}

export function emitCrmEvent(event: string, payload: unknown): void {
  ioInstance?.emit(event, payload);
}
