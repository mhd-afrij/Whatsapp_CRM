import { createServer } from "node:http";

import { createApp } from "./app";
import { env } from "./config/env";
import { isSupabaseAdminConfigured } from "./config/supabase";
import {
  initializeAuth,
  validateAuthRuntimeConfig,
} from "./modules/auth/auth.service";
import { whatsappManager } from "./modules/whatsapp/whatsapp.manager";
import { validateWhatsAppRuntimeConfig } from "./modules/whatsapp/whatsapp-crypto";
import { createSocketServer } from "./realtime/socket";

async function main(): Promise<void> {
  if (!isSupabaseAdminConfigured()) {
    if (env.NODE_ENV === "production") {
      throw new Error(
        "SUPABASE_URL and SUPABASE_SECRET_KEY are required in production",
      );
    }
    console.warn(
      "[db] WARNING: SUPABASE_URL / SUPABASE_SECRET_KEY not set — running in ephemeral in-memory mode",
    );
  }

  validateAuthRuntimeConfig({
    nodeEnv: env.NODE_ENV,
    jwtAccessSecret: env.JWT_ACCESS_SECRET,
    jwtRefreshSecret: env.JWT_REFRESH_SECRET,
  });

  await initializeAuth();
  await whatsappManager.initialize();

  // Fails fast in production when session persistence or the encryption key
  // is missing, instead of silently keeping sessions in memory.
  validateWhatsAppRuntimeConfig({
    nodeEnv: env.NODE_ENV,
    supabaseAdminConfigured: isSupabaseAdminConfigured(),
    encryptionKey: env.WHATSAPP_SESSION_ENCRYPTION_KEY,
  });

  const app = createApp();
  const httpServer = createServer(app);

  const io = createSocketServer(httpServer);

  // Restores saved Baileys sessions one account at a time with bounded
  // concurrency. A single account failure does not block the others.
  await whatsappManager.initialize();

  httpServer.listen(env.PORT, () => {
    console.log(`API listening on http://localhost:${env.PORT}`);
  });

  let shuttingDown = false;
  function shutdown(): void {
    if (shuttingDown) return;
    shuttingDown = true;
    void whatsappManager
      .shutdown()
      .catch(() => undefined)
      .finally(() => {
        // Close realtime connections first; otherwise HTTP keep-alives can
        // keep the process alive until the platform sends SIGKILL.
        io.close(() => {
          httpServer.close(() => {
            process.exit(0);
          });
        });
      });
  }

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

void main().catch((error) => {
  console.error(
    `Failed to start API: ${
      error instanceof Error ? error.message : "unknown startup error"
    }`,
  );
  process.exit(1);
});
