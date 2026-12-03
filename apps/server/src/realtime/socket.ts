import type { Server as HttpServer } from "node:http";

import { Server as SocketServer } from "socket.io";

import { env } from "../config/env";

let configured = false;

export function createSocketServer(httpServer: HttpServer): SocketServer {
  const io = new SocketServer(httpServer, {
    cors: {
      origin: env.SOCKET_IO_CORS_ORIGIN,
      credentials: true,
    },
  });

  configured = true;
  return io;
}

export function isSocketIoConfigured(): boolean {
  return configured;
}
