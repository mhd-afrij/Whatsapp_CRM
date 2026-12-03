import type { Request, Response } from "express";
import {
  liveHealthSchema,
  readyHealthSchema,
} from "@whatsapp-crm/shared";

import { isSupabaseConfigured } from "../../config/supabase";
import { isSocketIoConfigured } from "../../realtime/socket";

const service = "whatsapp-crm-api" as const;

function healthBase() {
  return {
    status: "ok" as const,
    service,
    timestamp: new Date().toISOString(),
  };
}

export function getLiveness(_request: Request, response: Response): void {
  response.status(200).json(liveHealthSchema.parse(healthBase()));
}

export function getReadiness(_request: Request, response: Response): void {
  const payload = readyHealthSchema.parse({
    ...healthBase(),
    checks: {
      supabase: isSupabaseConfigured() ? "configured" : "not_configured",
      socketIo: isSocketIoConfigured() ? "configured" : "not_configured",
    },
  });

  response.status(200).json(payload);
}
