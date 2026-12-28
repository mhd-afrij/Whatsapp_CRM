import { Router, type Request, type Response } from "express";
import { crmRepository } from "../../db/crm.repository";
import { apiRateLimiter } from "../../middleware/rate-limit";
import { requireAuth, requirePermission } from "../auth/auth.middleware";
import { getErrorDetails } from "../auth/errors";
import { DEFAULT_ORGANIZATION_ID } from "../settings/settings.service";
import { teamService } from "./team.service";

export const teamRouter = Router();
teamRouter.use(apiRateLimiter);

function resolveOrgId(request: Request): string {
  const headerOrg = request.headers["x-organization-id"];
  if (typeof headerOrg === "string" && headerOrg.trim()) {
    return headerOrg.trim();
  }
  return DEFAULT_ORGANIZATION_ID;
}

// GET /api/v1/team/overview - dashboard summary + enriched employees + teams + departments
teamRouter.get(
  "/overview",
  requireAuth,
  requirePermission("users.read"),
  async (request: Request, response: Response) => {
    try {
      const orgId = resolveOrgId(request);
      const [summary, employees, teams, departments] = await Promise.all([
        teamService.getDashboardSummary(orgId),
        teamService.listEmployees(orgId),
        teamService.listTeams(orgId),
        teamService.listDepartments(orgId),
      ]);
      response.json({
        data: { summary, employees, teams, departments },
      });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({ error: error.message, code: error.code });
    }
  },
);

// GET /api/v1/team/employees/:id - full employee profile (6 tabs)
teamRouter.get(
  "/employees/:id",
  requireAuth,
  requirePermission("users.read"),
  async (request: Request, response: Response) => {
    try {
      const orgId = resolveOrgId(request);
      const data = await teamService.getEmployeeProfile(orgId, String(request.params.id));
      response.json({ data });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({ error: error.message, code: error.code });
    }
  },
);

// PATCH /api/v1/team/employees/:id - update employee operational profile, teams, schedule, WA access
teamRouter.patch(
  "/employees/:id",
  requireAuth,
  requirePermission("users.update"),
  async (request: Request, response: Response) => {
    try {
      const orgId = resolveOrgId(request);
      const updated = await teamService.updateEmployeeProfile(
        request.auth!.user.id,
        orgId,
        String(request.params.id),
        request.body ?? {},
      );
      response.json({ data: updated });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({ error: error.message, code: error.code });
    }
  },
);

// PATCH /api/v1/team/me/availability - let any authenticated agent update their own availability status
teamRouter.patch(
  "/me/availability",
  requireAuth,
  async (request: Request, response: Response) => {
    try {
      const orgId = resolveOrgId(request);
      const availability = request.body?.availability;
      const allowed = new Set(["online", "offline", "away", "busy", "on_break"]);
      if (typeof availability !== "string" || !allowed.has(availability)) {
        response.status(400).json({
          error: "Invalid availability status",
          code: "bad_request",
        });
        return;
      }
      const updated = await teamService.updateEmployeeProfile(
        request.auth!.user.id,
        orgId,
        request.auth!.user.id,
        { availability: availability as "online" | "offline" | "away" | "busy" | "on_break" },
      );
      response.json({ data: updated });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({ error: error.message, code: error.code });
    }
  },
);

// POST /api/v1/team/employees/bulk - bulk actions with server-side permission checks
teamRouter.post(
  "/employees/bulk",
  requireAuth,
  requirePermission("users.read"),
  async (request: Request, response: Response) => {
    try {
      const orgId = resolveOrgId(request);
      const result = await teamService.bulkAction(
        request.auth!.user.id,
        request.auth!.permissions,
        orgId,
        request.body,
      );
      response.json({ data: result });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({ error: error.message, code: error.code });
    }
  },
);

// GET /api/v1/team/export - CSV export
teamRouter.get(
  "/export",
  requireAuth,
  requirePermission("analytics.export"),
  async (request: Request, response: Response) => {
    try {
      const orgId = resolveOrgId(request);
      const csv = await teamService.exportTeamCsv(orgId);
      response.setHeader("Content-Type", "text/csv; charset=utf-8");
      response.setHeader("Content-Disposition", 'attachment; filename="team-directory.csv"');
      response.send(csv);
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({ error: error.message, code: error.code });
    }
  },
);

// ---- Departments ----
teamRouter.get(
  "/departments",
  requireAuth,
  requirePermission("users.read"),
  async (request: Request, response: Response) => {
    try {
      const orgId = resolveOrgId(request);
      const data = await teamService.listDepartments(orgId);
      response.json({ data });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({ error: error.message, code: error.code });
    }
  },
);

teamRouter.post(
  "/departments",
  requireAuth,
  requirePermission("teams.manage"),
  async (request: Request, response: Response) => {
    try {
      const orgId = resolveOrgId(request);
      const data = await teamService.createDepartment(
        request.auth!.user.id,
        orgId,
        request.body ?? {},
      );
      response.status(201).json({ data });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({ error: error.message, code: error.code });
    }
  },
);

teamRouter.delete(
  "/departments/:id",
  requireAuth,
  requirePermission("teams.manage"),
  async (request: Request, response: Response) => {
    try {
      const orgId = resolveOrgId(request);
      await teamService.deleteDepartment(orgId, String(request.params.id));
      response.json({ data: { deleted: true } });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({ error: error.message, code: error.code });
    }
  },
);

// ---- Teams ----
teamRouter.get(
  "/teams",
  requireAuth,
  requirePermission("users.read"),
  async (request: Request, response: Response) => {
    try {
      const orgId = resolveOrgId(request);
      const data = await teamService.listTeams(orgId);
      response.json({ data });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({ error: error.message, code: error.code });
    }
  },
);

teamRouter.post(
  "/teams",
  requireAuth,
  requirePermission("teams.manage"),
  async (request: Request, response: Response) => {
    try {
      const orgId = resolveOrgId(request);
      const data = await teamService.createTeam(
        request.auth!.user.id,
        orgId,
        request.body ?? {},
      );
      response.status(201).json({ data });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({ error: error.message, code: error.code });
    }
  },
);

teamRouter.patch(
  "/teams/:id",
  requireAuth,
  requirePermission("teams.manage"),
  async (request: Request, response: Response) => {
    try {
      const orgId = resolveOrgId(request);
      const data = await teamService.updateTeam(
        request.auth!.user.id,
        orgId,
        String(request.params.id),
        request.body ?? {},
      );
      response.json({ data });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({ error: error.message, code: error.code });
    }
  },
);

teamRouter.delete(
  "/teams/:id",
  requireAuth,
  requirePermission("teams.manage"),
  async (request: Request, response: Response) => {
    try {
      const orgId = resolveOrgId(request);
      const transferToTeamId =
        typeof request.query.transferToTeamId === "string"
          ? request.query.transferToTeamId
          : request.body?.transferToTeamId;
      await teamService.deleteTeam(
        request.auth!.user.id,
        orgId,
        String(request.params.id),
        transferToTeamId,
      );
      response.json({ data: { deleted: true } });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({ error: error.message, code: error.code });
    }
  },
);

// ---- WhatsApp Agent Assignment & Routing ----
teamRouter.get(
  "/conversations",
  requireAuth,
  requirePermission("users.read"),
  async (_request: Request, response: Response) => {
    try {
      const data = await crmRepository.listConversations();
      response.json({ data });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({ error: error.message, code: error.code });
    }
  },
);

teamRouter.post(
  "/assignments",
  requireAuth,
  requirePermission("inbox.assign"),
  async (request: Request, response: Response) => {
    try {
      const orgId = resolveOrgId(request);
      const data = await teamService.assignConversation(
        request.auth!.user.id,
        orgId,
        request.body ?? {},
      );
      response.json({ data });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({ error: error.message, code: error.code });
    }
  },
);

teamRouter.get(
  "/assignments/history",
  requireAuth,
  requirePermission("users.read"),
  async (request: Request, response: Response) => {
    try {
      const orgId = resolveOrgId(request);
      const data = await teamService.listAssignmentHistory(orgId);
      response.json({ data });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({ error: error.message, code: error.code });
    }
  },
);

// ---- Performance Analytics ----
teamRouter.get(
  "/analytics",
  requireAuth,
  requirePermission("analytics.view"),
  async (request: Request, response: Response) => {
    try {
      const orgId = resolveOrgId(request);
      const range = typeof request.query.range === "string" ? request.query.range : "30d";
      const data = await teamService.getPerformanceAnalytics(orgId, range);
      response.json({ data });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({ error: error.message, code: error.code });
    }
  },
);
