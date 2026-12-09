import { createServer } from "node:http";

import { createApp } from "./app";
import { env } from "./config/env";
import { initializeAuth } from "./modules/auth/auth.service";
import { whatsAppService } from "./modules/whatsapp/whatsapp.service";
import { createSocketServer } from "./realtime/socket";

async function main(): Promise<void> {
  await initializeAuth();
  whatsAppService.start();

  const app = createApp();
  const httpServer = createServer(app);

  createSocketServer(httpServer);

  httpServer.listen(env.PORT, () => {
    console.log(`API listening on http://localhost:${env.PORT}`);
  });

  function shutdown(): void {
    httpServer.close(() => {
      process.exit(0);
    });
  }

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

void main();
