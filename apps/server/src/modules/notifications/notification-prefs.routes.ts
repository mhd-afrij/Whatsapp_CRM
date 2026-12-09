import { Router, type Request, type Response } from "express";
import { notificationPrefsService } from "./notification-prefs.service";
import { requireAuth, requirePermission } from "../auth/auth.middleware";
import { getErrorDetails } from "../auth/errors";
import { apiRateLimiter } from "../../middleware/rate-limit";

const prefsRouter = Router();
prefsRouter.use(apiRateLimiter);

// GET /api/v1/notification-prefs - get user notification preferences
prefsRouter.get(
  "/",
  requireAuth,
  requirePermission("settings.view"),
  async (request: Request, response: Response) => {
    const userId = request.auth?.user.id;

    if (!userId) {
      response.status(401).json({
        error: { code: "unauthenticated", message: "User ID required" },
      });
      return;
    }

    try {
      const prefs = await notificationPrefsService.getUserPrefs(userId);
      response.json({ data: prefs });
    } catch {
      response.status(500).json({
        error: { code: "internal_error", message: "Failed to fetch notification preferences" },
      });
    }
  }
);

// PUT /api/v1/notification-prefs - update user notification preferences
prefsRouter.put(
  "/",
  requireAuth,
  requirePermission("settings.manage"),
  async (request: Request, response: Response) => {
    const userId = request.auth?.user.id;
    const prefs = request.body;

    if (!userId || !Array.isArray(prefs)) {
      response.status(400).json({
        error: { code: "bad_request", message: "userId and prefs array required" },
      });
      return;
    }

    try {
      const updated = await notificationPrefsService.updateUserPrefs(
        userId,
        prefs
      );
      response.json({ data: updated });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
  }
);

export { prefsRouter };