import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { apiRateLimiter } from "../../middleware/rate-limit";
import { requireAuth, requirePermission } from "../auth/auth.middleware";
import { DEFAULT_ORGANIZATION_ID } from "../settings/settings.service";
import { dashboardService } from "./dashboard.service";

export const dashboardRouter = Router();
dashboardRouter.use(apiRateLimiter);

const querySchema = z.object({
  range: z
    .enum([
      "today",
      "yesterday",
      "7d",
      "30d",
      "90d",
      "this_month",
      "prev_month",
      "custom",
    ])
    .default("30d"),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  accountId: z.string().trim().min(1).optional(),
  scope: z.enum(["org", "mine"]).optional(),
});

dashboardRouter.get(
  "/overview",
  requireAuth,
  requirePermission("crm.lead.view"),
  async (request: Request, response: Response) => {
    const parsed = querySchema.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json({
        error: {
          code: "invalid_query",
          message: parsed.error.issues[0]?.message ?? "Invalid dashboard query",
        },
      });
      return;
    }

    const auth = request.auth!;
    const data = await dashboardService.getOverview({
      userId: auth.user.id,
      userName: auth.user.name,
      roleName: auth.role.name,
      roleSlug: auth.role.slug,
      permissions: auth.permissions,
      organizationId: DEFAULT_ORGANIZATION_ID,
      range: parsed.data.range,
      ...(parsed.data.from ? { from: parsed.data.from } : {}),
      ...(parsed.data.to ? { to: parsed.data.to } : {}),
      ...(parsed.data.accountId ? { accountId: parsed.data.accountId } : {}),
      ...(parsed.data.scope ? { scope: parsed.data.scope } : {}),
    });

    response.json(data);
  },
);

dashboardRouter.get(
  "/connection-health",
  requireAuth,
  requirePermission("crm.lead.view"),
  async (request: Request, response: Response) => {
    const auth = request.auth!;
    const data = await dashboardService.getOverview({
      userId: auth.user.id,
      userName: auth.user.name,
      roleName: auth.role.name,
      roleSlug: auth.role.slug,
      permissions: auth.permissions,
      organizationId: DEFAULT_ORGANIZATION_ID,
      range: "7d",
    });

    response.json({ accounts: data.accounts });
  },
);
