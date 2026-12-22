import { Router, type Request, type Response } from "express";

import { apiRateLimiter } from "../../middleware/rate-limit";
import { AppError } from "../auth/errors";
import { requireAuth, requirePermission } from "../auth/auth.middleware";
import {
  DEFAULT_ORGANIZATION_ID,
  settingsService,
  workspaceSettingsSchema,
} from "./settings.service";

const settingsRouter = Router();
settingsRouter.use(apiRateLimiter);

function resolveAuthorizedOrganizationId(request: Request): string {
  const headerOrg = request.headers["x-organization-id"];
  if (typeof headerOrg === "string" && headerOrg.trim()) {
    const requestedOrg = headerOrg.trim();
    if (requestedOrg !== DEFAULT_ORGANIZATION_ID) {
      throw new AppError(
        403,
        "forbidden",
        "You do not have access to this organization",
      );
    }
  }
  return DEFAULT_ORGANIZATION_ID;
}

settingsRouter.get(
  "/",
  requireAuth,
  requirePermission("settings.view"),
  async (request: Request, response: Response) => {
    const orgId = resolveAuthorizedOrganizationId(request);
    const settings = await settingsService.getSettings(orgId);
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

  const orgId = resolveAuthorizedOrganizationId(request);
  const updated = await settingsService.updateSettings(
    orgId,
    parsed.data,
    request.auth?.user.id,
  );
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
