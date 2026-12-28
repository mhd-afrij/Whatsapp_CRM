import { Router, type Request, type Response } from "express";
import { z } from "zod";

import {
  apiRateLimiter,
  testMessageRateLimiter,
} from "../../middleware/rate-limit";
import { AppError } from "../auth/errors";
import { requireAuth, requirePermission } from "../auth/auth.middleware";
import {
  DEFAULT_ORGANIZATION_ID,
  settingsService,
  workspaceSettingsSchema,
} from "./settings.service";
import {
  settingsExtraService,
  whatsappConfigPatchSchema,
} from "./settings-extra.service";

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

function actorMeta(request: Request) {
  return {
    actorId: request.auth?.user.id ?? "",
    actorEmail: request.auth?.user.email ?? "system",
    ipAddress: request.ip || request.socket.remoteAddress || undefined,
  };
}

function sendValidationError(
  response: Response,
  zodError: z.ZodError,
): void {
  const first = zodError.issues[0];
  const field = first?.path?.length ? String(first.path.join(".")) : undefined;
  const message = first?.message ?? "Invalid request payload";
  response.status(400).json({
    code: "validation_error",
    message,
    ...(field ? { field } : {}),
    error: {
      code: "validation_error",
      message,
      ...(field ? { field } : {}),
    },
  });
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
    sendValidationError(response, parsed.error);
    return;
  }

  const orgId = resolveAuthorizedOrganizationId(request);
  const meta = actorMeta(request);
  const updated = await settingsService.updateSettings(
    orgId,
    parsed.data,
    meta.actorId,
    { actorEmail: meta.actorEmail, ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}) },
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

settingsRouter.post(
  "/workspace/logo",
  requireAuth,
  requirePermission("settings.manage"),
  async (request: Request, response: Response) => {
    const parsed = z
      .object({
        dataUrl: z
          .string()
          .trim()
          .refine(
            (v) =>
              /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(
                v,
              ) || /^https?:\/\/.+/.test(v),
            "Provide a valid PNG, JPEG, WebP, SVG data URL or https image URL",
          )
          .refine((v) => v.length <= 2_800_000, "Logo image must be under 2 MB"),
      })
      .safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const orgId = resolveAuthorizedOrganizationId(request);
    const meta = actorMeta(request);
    const updated = await settingsService.updateSettings(
      orgId,
      { logoUrl: parsed.data.dataUrl },
      meta.actorId,
      { actorEmail: meta.actorEmail, ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}) },
    );
    response.json(updated);
  },
);

settingsRouter.delete(
  "/workspace/logo",
  requireAuth,
  requirePermission("settings.manage"),
  async (request: Request, response: Response) => {
    const orgId = resolveAuthorizedOrganizationId(request);
    const meta = actorMeta(request);
    const updated = await settingsService.updateSettings(
      orgId,
      { logoUrl: "" },
      meta.actorId,
      { actorEmail: meta.actorEmail, ...(meta.ipAddress ? { ipAddress: meta.ipAddress } : {}) },
    );
    response.json(updated);
  },
);

// --- WhatsApp Cloud Configuration ---
settingsRouter.get(
  "/whatsapp",
  requireAuth,
  requirePermission("whatsapp.accounts.view"),
  async (request: Request, response: Response) => {
    const orgId = resolveAuthorizedOrganizationId(request);
    const data = await settingsExtraService.getWhatsAppConfig(orgId);
    response.json({ data });
  },
);

settingsRouter.patch(
  "/whatsapp",
  requireAuth,
  requirePermission("whatsapp.accounts.manage"),
  async (request: Request, response: Response) => {
    const parsed = whatsappConfigPatchSchema.safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const orgId = resolveAuthorizedOrganizationId(request);
    const meta = actorMeta(request);
    const cleanPatch = Object.fromEntries(
      Object.entries(parsed.data).filter(([, v]) => v !== undefined),
    ) as Parameters<typeof settingsExtraService.updateWhatsAppConfig>[1];
    const data = await settingsExtraService.updateWhatsAppConfig(
      orgId,
      cleanPatch,
      meta.actorId,
      meta.actorEmail,
      meta.ipAddress,
    );
    response.json({ data });
  },
);

settingsRouter.post(
  "/whatsapp/rotate-verify-token",
  requireAuth,
  requirePermission("whatsapp.accounts.manage"),
  async (request: Request, response: Response) => {
    const orgId = resolveAuthorizedOrganizationId(request);
    const meta = actorMeta(request);
    const data = await settingsExtraService.rotateVerifyToken(
      orgId,
      meta.actorId,
      meta.actorEmail,
      meta.ipAddress,
    );
    response.json({ data });
  },
);

settingsRouter.post(
  "/whatsapp/rotate-access-token",
  requireAuth,
  requirePermission("whatsapp.accounts.manage"),
  async (request: Request, response: Response) => {
    const parsed = z
      .object({
        accessToken: z.string().trim().min(12).max(500),
        expiresAt: z.string().datetime().nullable().optional(),
      })
      .safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const orgId = resolveAuthorizedOrganizationId(request);
    const meta = actorMeta(request);
    const data = await settingsExtraService.rotateAccessToken(
      orgId,
      parsed.data.accessToken,
      parsed.data.expiresAt ?? null,
      meta.actorId,
      meta.actorEmail,
      meta.ipAddress,
    );
    response.json({ data });
  },
);

settingsRouter.post(
  "/whatsapp/test-connection",
  requireAuth,
  requirePermission("whatsapp.accounts.manage"),
  async (request: Request, response: Response) => {
    const orgId = resolveAuthorizedOrganizationId(request);
    const result = await settingsExtraService.testWhatsAppConnection(
      orgId,
      request.auth!.user.id,
    );
    response.json({ data: result });
  },
);

settingsRouter.post(
  "/whatsapp/test-message",
  testMessageRateLimiter,
  requireAuth,
  requirePermission("whatsapp.messages.send"),
  async (request: Request, response: Response) => {
    const parsed = z
      .object({
        phone: z.string().trim().min(6).max(32),
        message: z.string().trim().min(1).max(1000),
      })
      .safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const orgId = resolveAuthorizedOrganizationId(request);
    const meta = actorMeta(request);
    const result = await settingsExtraService.sendTestMessage(
      orgId,
      parsed.data.phone,
      parsed.data.message,
      meta.actorId,
      meta.actorEmail,
      meta.ipAddress,
    );
    response.json({ data: result });
  },
);

// --- WhatsApp Message Templates ---
settingsRouter.get(
  "/templates",
  requireAuth,
  requirePermission("whatsapp.accounts.view"),
  async (request: Request, response: Response) => {
    const orgId = resolveAuthorizedOrganizationId(request);
    const status =
      typeof request.query.status === "string" ? request.query.status : undefined;
    const q = typeof request.query.q === "string" ? request.query.q : undefined;
    const limit = request.query.limit ? Number(request.query.limit) : undefined;
    const offset = request.query.offset ? Number(request.query.offset) : undefined;
    const res = await settingsExtraService.listTemplates(orgId, {
      ...(status ? { status } : {}),
      ...(q ? { q } : {}),
      ...(limit !== undefined ? { limit } : {}),
      ...(offset !== undefined ? { offset } : {}),
    });
    response.json({ items: res.items, data: res.items, total: res.total });
  },
);

settingsRouter.post(
  "/templates",
  requireAuth,
  requirePermission("whatsapp.accounts.manage"),
  async (request: Request, response: Response) => {
    const parsed = z
      .object({
        name: z.string().trim().min(1).max(80),
        category: z.enum(["UTILITY", "MARKETING", "AUTHENTICATION"]).default("UTILITY"),
        language: z.string().trim().min(2).max(16).default("en_US"),
        body: z.string().trim().min(1).max(1024),
      })
      .safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const orgId = resolveAuthorizedOrganizationId(request);
    const meta = actorMeta(request);
    const item = await settingsExtraService.createTemplate(
      orgId,
      parsed.data,
      meta.actorId,
      meta.actorEmail,
      meta.ipAddress,
    );
    response.status(201).json({ data: item });
  },
);

settingsRouter.post(
  "/templates/sync",
  requireAuth,
  requirePermission("whatsapp.accounts.manage"),
  async (request: Request, response: Response) => {
    const orgId = resolveAuthorizedOrganizationId(request);
    const meta = actorMeta(request);
    const items = await settingsExtraService.syncTemplates(
      orgId,
      meta.actorId,
      meta.actorEmail,
      meta.ipAddress,
    );
    response.json({ items, data: items });
  },
);

settingsRouter.patch(
  "/templates/:id",
  requireAuth,
  requirePermission("whatsapp.accounts.manage"),
  async (request: Request, response: Response) => {
    const parsed = z
      .object({
        category: z.enum(["UTILITY", "MARKETING", "AUTHENTICATION"]).optional(),
        body: z.string().trim().min(1).max(1024).optional(),
      })
      .safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const orgId = resolveAuthorizedOrganizationId(request);
    const meta = actorMeta(request);
    const cleanPatch = Object.fromEntries(
      Object.entries(parsed.data).filter(([, v]) => v !== undefined),
    ) as { category?: string; body?: string };
    const item = await settingsExtraService.updateTemplate(
      orgId,
      String(request.params.id),
      cleanPatch,
      meta.actorId,
      meta.actorEmail,
      meta.ipAddress,
    );
    response.json({ data: item });
  },
);

settingsRouter.delete(
  "/templates/:id",
  requireAuth,
  requirePermission("whatsapp.accounts.manage"),
  async (request: Request, response: Response) => {
    const orgId = resolveAuthorizedOrganizationId(request);
    const meta = actorMeta(request);
    await settingsExtraService.deleteTemplate(
      orgId,
      String(request.params.id),
      meta.actorId,
      meta.actorEmail,
      meta.ipAddress,
    );
    response.json({ deleted: true });
  },
);

// --- Pipelines & Stages ---
settingsRouter.get(
  "/pipelines",
  requireAuth,
  requirePermission("crm.lead.view"),
  async (request: Request, response: Response) => {
    const orgId = resolveAuthorizedOrganizationId(request);
    const pipelines = await settingsExtraService.listPipelines(orgId);
    response.json({ data: pipelines });
  },
);

settingsRouter.post(
  "/pipelines",
  requireAuth,
  requirePermission("crm.lead.manage"),
  async (request: Request, response: Response) => {
    const parsed = z
      .object({ name: z.string().trim().min(1).max(80) })
      .safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const orgId = resolveAuthorizedOrganizationId(request);
    const meta = actorMeta(request);
    const pipeline = await settingsExtraService.createPipeline(
      orgId,
      parsed.data.name,
      meta.actorId,
      meta.actorEmail,
      meta.ipAddress,
    );
    response.status(201).json({ data: pipeline });
  },
);

settingsRouter.patch(
  "/pipelines/:id",
  requireAuth,
  requirePermission("crm.lead.manage"),
  async (request: Request, response: Response) => {
    const parsed = z
      .object({ name: z.string().trim().min(1).max(80) })
      .safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const orgId = resolveAuthorizedOrganizationId(request);
    const meta = actorMeta(request);
    const pipeline = await settingsExtraService.updatePipeline(
      orgId,
      String(request.params.id),
      parsed.data.name,
      meta.actorId,
      meta.actorEmail,
      meta.ipAddress,
    );
    response.json({ data: pipeline });
  },
);

settingsRouter.delete(
  "/pipelines/:id",
  requireAuth,
  requirePermission("crm.lead.manage"),
  async (request: Request, response: Response) => {
    const orgId = resolveAuthorizedOrganizationId(request);
    const meta = actorMeta(request);
    await settingsExtraService.deletePipeline(
      orgId,
      String(request.params.id),
      meta.actorId,
      meta.actorEmail,
      meta.ipAddress,
    );
    response.json({ deleted: true });
  },
);

settingsRouter.post(
  "/pipelines/:id/stages",
  requireAuth,
  requirePermission("crm.lead.manage"),
  async (request: Request, response: Response) => {
    const parsed = z
      .object({
        name: z.string().trim().min(1).max(60),
        probability: z.coerce.number().int().min(0).max(100),
        color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "Use hex color #RRGGBB"),
        isTerminal: z.boolean().optional(),
      })
      .safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const orgId = resolveAuthorizedOrganizationId(request);
    const meta = actorMeta(request);
    const stage = await settingsExtraService.createStage(
      orgId,
      String(request.params.id),
      {
        name: parsed.data.name,
        probability: parsed.data.probability,
        color: parsed.data.color,
        ...(parsed.data.isTerminal !== undefined
          ? { isTerminal: parsed.data.isTerminal }
          : {}),
      },
      meta.actorId,
      meta.actorEmail,
      meta.ipAddress,
    );
    response.status(201).json({ data: stage });
  },
);

settingsRouter.patch(
  "/pipelines/:id/stages/reorder",
  requireAuth,
  requirePermission("crm.lead.manage"),
  async (request: Request, response: Response) => {
    const parsed = z
      .object({ stageIds: z.array(z.string().min(1)).min(1) })
      .safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const orgId = resolveAuthorizedOrganizationId(request);
    const meta = actorMeta(request);
    const stages = await settingsExtraService.reorderStages(
      orgId,
      String(request.params.id),
      parsed.data.stageIds,
      meta.actorId,
      meta.actorEmail,
      meta.ipAddress,
    );
    response.json({ data: stages });
  },
);

settingsRouter.patch(
  "/pipelines/:id/stages/:stageId",
  requireAuth,
  requirePermission("crm.lead.manage"),
  async (request: Request, response: Response) => {
    const parsed = z
      .object({
        name: z.string().trim().min(1).max(60).optional(),
        probability: z.coerce.number().int().min(0).max(100).optional(),
        color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).optional(),
        isTerminal: z.boolean().optional(),
      })
      .safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const orgId = resolveAuthorizedOrganizationId(request);
    const meta = actorMeta(request);
    const cleanPatch = Object.fromEntries(
      Object.entries(parsed.data).filter(([, v]) => v !== undefined),
    ) as { name?: string; probability?: number; color?: string; isTerminal?: boolean };
    const stage = await settingsExtraService.updateStage(
      orgId,
      String(request.params.id),
      String(request.params.stageId),
      cleanPatch,
      meta.actorId,
      meta.actorEmail,
      meta.ipAddress,
    );
    response.json({ data: stage });
  },
);

settingsRouter.delete(
  "/pipelines/:id/stages/:stageId",
  requireAuth,
  requirePermission("crm.lead.manage"),
  async (request: Request, response: Response) => {
    const moveToStageId =
      typeof request.query.moveToStageId === "string"
        ? request.query.moveToStageId
        : typeof request.body?.moveToStageId === "string"
          ? request.body.moveToStageId
          : undefined;
    const orgId = resolveAuthorizedOrganizationId(request);
    const meta = actorMeta(request);
    const result = await settingsExtraService.deleteStage(
      orgId,
      String(request.params.id),
      String(request.params.stageId),
      moveToStageId,
      meta.actorId,
      meta.actorEmail,
      meta.ipAddress,
    );
    response.json(result);
  },
);

// --- Automations ---
settingsRouter.get(
  "/automations",
  requireAuth,
  requirePermission("settings.view"),
  async (request: Request, response: Response) => {
    const orgId = resolveAuthorizedOrganizationId(request);
    const items = await settingsExtraService.listAutomations(orgId);
    response.json({ data: items });
  },
);

settingsRouter.post(
  "/automations",
  requireAuth,
  requirePermission("settings.manage"),
  async (request: Request, response: Response) => {
    const parsed = z
      .object({
        name: z.string().trim().min(1).max(120),
        trigger: z.string().trim().min(1).max(160),
        conditions: z.array(z.string().trim().min(1)).default([]),
        actions: z.array(z.string().trim().min(1)).min(1),
        enabled: z.boolean().optional(),
      })
      .safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const orgId = resolveAuthorizedOrganizationId(request);
    const meta = actorMeta(request);
    const item = await settingsExtraService.createAutomation(
      orgId,
      {
        name: parsed.data.name,
        trigger: parsed.data.trigger,
        conditions: parsed.data.conditions,
        actions: parsed.data.actions,
        ...(parsed.data.enabled !== undefined
          ? { enabled: parsed.data.enabled }
          : {}),
      },
      meta.actorId,
      meta.actorEmail,
      meta.ipAddress,
    );
    response.status(201).json({ data: item });
  },
);

settingsRouter.patch(
  "/automations/:id",
  requireAuth,
  requirePermission("settings.manage"),
  async (request: Request, response: Response) => {
    const parsed = z
      .object({ enabled: z.boolean() })
      .safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const orgId = resolveAuthorizedOrganizationId(request);
    const meta = actorMeta(request);
    const item = await settingsExtraService.toggleAutomation(
      orgId,
      String(request.params.id),
      parsed.data.enabled,
      meta.actorId,
      meta.actorEmail,
      meta.ipAddress,
    );
    response.json({ data: item });
  },
);

settingsRouter.delete(
  "/automations/:id",
  requireAuth,
  requirePermission("settings.manage"),
  async (request: Request, response: Response) => {
    const orgId = resolveAuthorizedOrganizationId(request);
    const meta = actorMeta(request);
    await settingsExtraService.deleteAutomation(
      orgId,
      String(request.params.id),
      meta.actorId,
      meta.actorEmail,
      meta.ipAddress,
    );
    response.json({ deleted: true });
  },
);

// --- Billing & Plan ---
settingsRouter.get(
  "/billing",
  requireAuth,
  requirePermission("billing.view"),
  async (_request: Request, response: Response) => {
    const summary = await settingsExtraService.getBillingSummary();
    response.json({ data: summary });
  },
);

// --- Security Data Export ---
settingsRouter.post(
  "/security/export-data",
  requireAuth,
  requirePermission("settings.manage"),
  async (request: Request, response: Response) => {
    const orgId = resolveAuthorizedOrganizationId(request);
    const meta = actorMeta(request);
    const exportPayload = await settingsExtraService.exportWorkspaceData(
      orgId,
      meta.actorId,
      meta.actorEmail,
      meta.ipAddress,
    );
    response.json({ data: exportPayload });
  },
);

// --- Danger Zone ---
settingsRouter.post(
  "/danger/transfer-ownership",
  requireAuth,
  requirePermission("org.manage"),
  async (request: Request, response: Response) => {
    const parsed = z
      .object({
        targetUserId: z.string().uuid("Select a valid team member"),
        password: z.string().min(1, "Password is required"),
        confirmation: z.string().trim().min(1, "Confirmation is required"),
      })
      .safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const meta = actorMeta(request);
    await settingsExtraService.transferOwnership(
      meta.actorId,
      parsed.data.targetUserId,
      parsed.data.password,
      parsed.data.confirmation,
      meta.ipAddress,
    );
    response.json({ transferred: true });
  },
);

settingsRouter.post(
  "/danger/delete-workspace",
  requireAuth,
  requirePermission("org.manage"),
  async (request: Request, response: Response) => {
    const parsed = z
      .object({
        workspaceName: z.string().trim().min(1, "Workspace name is required"),
        password: z.string().min(1, "Password is required"),
      })
      .safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const orgId = resolveAuthorizedOrganizationId(request);
    const meta = actorMeta(request);
    await settingsExtraService.deleteWorkspace(
      orgId,
      meta.actorId,
      parsed.data.workspaceName,
      parsed.data.password,
      meta.ipAddress,
    );
    response.json({ deleted: true });
  },
);

export { settingsRouter };
