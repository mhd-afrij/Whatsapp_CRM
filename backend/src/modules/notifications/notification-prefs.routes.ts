import { Router, type Request, type Response } from "express";
import { notificationEventTypeSchema } from "@whatsapp-crm/shared";
import { z } from "zod";

import { apiRateLimiter } from "../../middleware/rate-limit";
import { requireAuth, requirePermission } from "../auth/auth.middleware";
import {
  notificationPrefsService,
  type NotificationType,
} from "./notification-prefs.service";

const prefsRouter = Router();
prefsRouter.use(apiRateLimiter);

const updatePrefsSchema = z.array(
  z.object({
    type: notificationEventTypeSchema,
    in_app: z.boolean().optional(),
    email: z.boolean().optional(),
    push: z.boolean().optional(),
  }),
);

prefsRouter.get(
  "/",
  requireAuth,
  requirePermission("settings.view"),
  async (request: Request, response: Response) => {
    const userId = request.auth!.user.id;
    const prefs = await notificationPrefsService.getUserPrefs(userId);
    response.json({ data: prefs });
  },
);

prefsRouter.put(
  "/",
  requireAuth,
  requirePermission("settings.view"),
  async (request: Request, response: Response) => {
    const parsed = updatePrefsSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({
        code: "validation_error",
        message: parsed.error.issues[0]?.message ?? "Invalid notification preferences",
        error: {
          code: "validation_error",
          message: parsed.error.issues[0]?.message ?? "Invalid notification preferences",
        },
      });
      return;
    }

    const updated = await notificationPrefsService.updateUserPrefs(
      request.auth!.user.id,
      parsed.data.map((p) => ({
        type: p.type as NotificationType,
        ...(p.in_app !== undefined ? { in_app: p.in_app } : {}),
        ...(p.email !== undefined ? { email: p.email } : {}),
        ...(p.push !== undefined ? { push: p.push } : {}),
      })),
      request.auth!.user.email,
      request.ip || request.socket.remoteAddress || undefined,
    );
    response.json({ data: updated });
  },
);

export { prefsRouter };
