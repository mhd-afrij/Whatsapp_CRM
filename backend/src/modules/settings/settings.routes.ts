import { Router, type Request, type Response } from "express";

import { apiRateLimiter } from "../../middleware/rate-limit";
import { requireAuth, requirePermission } from "../auth/auth.middleware";
import {
  settingsService,
  workspaceSettingsSchema,
} from "./settings.service";

const settingsRouter = Router();
settingsRouter.use(apiRateLimiter);

settingsRouter.get(
  "/",
  requireAuth,
  requirePermission("settings.view"),
  (_request: Request, response: Response) => {
    const settings = settingsService.getSettings("default");
    response.json(settings);
  },
);

async function handleUpdate(request: Request, response: Response) {
  const parsed = workspaceSettingsSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({
      error: {
        code: "validation_error",
        message: parsed.error.issues[0]?.message ?? "Invalid settings payload",
      },
    });
    return;
  }

  const updated = settingsService.updateSettings("default", parsed.data);
  response.json(updated);
}

settingsRouter.patch(
  "/",
  requireAuth,
  requirePermission("settings.manage"),
  handleUpdate,
);

settingsRouter.put(
  "/",
  requireAuth,
  requirePermission("settings.manage"),
  handleUpdate,
);

export { settingsRouter };
