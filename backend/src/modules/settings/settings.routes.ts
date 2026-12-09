import { Router, type Request, type Response } from "express";
import { settingsService } from "./settings.service";
import { requireAuth, requirePermission } from "../auth/auth.middleware";
import { getErrorDetails } from "../auth/errors";
import { apiRateLimiter } from "../../middleware/rate-limit";

const settingsRouter = Router();
settingsRouter.use(apiRateLimiter);

// GET /api/v1/settings - get all workspace settings
settingsRouter.get(
  "/",
  requireAuth,
  requirePermission("settings.view"),
  async (request: Request, response: Response) => {
    try {
      const settings = await settingsService.getAllSettings();
      response.json({ data: settings });
    } catch {
      response.status(500).json({
        error: { code: "internal_error", message: "Failed to fetch workspace settings" },
      });
    }
  }
);

// PATCH /api/v1/settings - update a workspace setting
settingsRouter.patch(
  "/",
  requireAuth,
  requirePermission("settings.manage"),
  async (request: Request, response: Response) => {
    const { key, value } = request.body;
    const userId = request.auth?.user.id;

    if (!key || value === undefined) {
      response.status(400).json({
        error: { code: "bad_request", message: "key and value required" },
      });
      return;
    }

    if (!settingsService.validateKey(key)) {
      response.status(400).json({
        error: { code: "bad_request", message: "Invalid setting key" },
      });
      return;
    }

    try {
      const setting = await settingsService.updateSetting(
        key,
        String(value),
        userId!
      );
      response.json({ data: setting });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
  }
);

export { settingsRouter };