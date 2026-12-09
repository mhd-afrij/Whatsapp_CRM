import { Router, type Request, type Response } from "express";
import { settingsService } from "./settings.service";
import { requireAuth, requirePermission } from "../auth/auth.middleware";

const settingsRouter = Router();

// GET /api/v1/settings - get all workspace settings
settingsRouter.get(
  "/",
  requireAuth,
  requirePermission("settings.view"),
  async (request: Request, response: Response) => {
    try {
      const settings = await settingsService.getAllSettings();
      response.json({ data: settings });
    } catch (err) {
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
    const userId = (request as any).auth?.user?.id;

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
        key as any,
        String(value),
        userId!
      );
      response.json({ data: setting });
    } catch (err: any) {
      response.status(err.statusCode || 500).json({
        error: { code: err.code || "internal_error", message: err.message },
      });
    }
  }
);

export { settingsRouter };