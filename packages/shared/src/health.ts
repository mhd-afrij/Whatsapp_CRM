import { z } from "zod";

export const liveHealthSchema = z.object({
  status: z.literal("ok"),
  service: z.literal("whatsapp-crm-api"),
  timestamp: z.string().datetime(),
});

export const readyHealthSchema = liveHealthSchema.extend({
  checks: z.object({
    supabase: z.enum(["configured", "not_configured"]),
    socketIo: z.enum(["configured", "not_configured"]),
  }),
});

export type LiveHealth = z.infer<typeof liveHealthSchema>;
export type ReadyHealth = z.infer<typeof readyHealthSchema>;
