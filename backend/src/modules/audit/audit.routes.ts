import { Router, type Request, type Response } from "express";
import { auditService } from "./audit.service";
import { requireAuth, requirePermission } from "../auth/auth.middleware";
import { apiRateLimiter } from "../../middleware/rate-limit";

const auditRouter = Router();
auditRouter.use(apiRateLimiter);

// GET /api/v1/audit-logs - list audit logs
auditRouter.get(
  "/",
  requireAuth,
  requirePermission("audit.view"),
  async (request: Request, response: Response) => {
    const {
      user,
      action,
      entity,
      dateFrom,
      dateTo,
      cursor,
      limit,
      offset,
    } = request.query;

    try {
      const result = await auditService.listLogs({
        user: user as string,
        action: action as string,
        entity: entity as string,
        dateFrom: dateFrom as string,
        dateTo: dateTo as string,
        cursor: cursor as string,
        ...(limit !== undefined ? { limit: Number(limit) } : {}),
        ...(offset !== undefined ? { offset: Number(offset) } : {}),
      });
      response.json({
        items: result.items,
        data: result.items,
        total: result.total,
      });
    } catch {
      response.status(500).json({
        error: { code: "internal_error", message: "Failed to fetch audit logs" },
      });
    }
  }
);

// GET /api/v1/audit-logs/export.csv - export audit logs as CSV
auditRouter.get(
  "/export.csv",
  requireAuth,
  requirePermission("audit.view"),
  async (request: Request, response: Response) => {
    const {
      user,
      action,
      entity,
      dateFrom,
      dateTo,
    } = request.query;

    try {
      const csv = await auditService.exportCsv({
        user: user as string,
        action: action as string,
        entity: entity as string,
        dateFrom: dateFrom as string,
        dateTo: dateTo as string,
      });

      // Set headers for CSV download
      response.attachment("audit-logs.csv");
      response.send(csv);
    } catch {
      response.status(500).json({
        error: { code: "internal_error", message: "Failed to export audit logs" },
      });
    }
  }
);

export { auditRouter };