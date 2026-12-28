import { randomUUID } from "node:crypto";
import { Router, type Request, type Response } from "express";
import {
  createContactSchema,
  createMessageSchema,
  createSegmentSchema,
  createTagSchema,
  createTaskSchema,
  customFieldTypeSchema,
  updateTaskSchema,
} from "@whatsapp-crm/shared";
import { z } from "zod";
import { crmRepository } from "../../db/crm.repository";
import { apiRateLimiter } from "../../middleware/rate-limit";
import { requireAuth, requirePermission } from "../auth/auth.middleware";
import { getErrorDetails } from "../auth/errors";
import { whatsappManager } from "../whatsapp/whatsapp.manager";
import { DEFAULT_ORGANIZATION_ID } from "../settings/settings.service";
import { settingsExtraService } from "../settings/settings-extra.service";
import { crmService } from "./crm.service";

const crmRouter = Router();
crmRouter.use(apiRateLimiter);

// POST /api/v1/customers - create customer from contact
crmRouter.post(
  "/customers",
  requireAuth,
  requirePermission("crm.lead.edit"),
  async (request: Request, response: Response) => {
    const { contactId } = request.body;
    const userId = request.auth?.user.id;

    if (!contactId) {
      response.status(400).json({
        error: { code: "bad_request", message: "contactId required" },
      });
      return;
    }

    try {
      const customer = await crmService.createCustomerFromContact(
        contactId,
        userId!,
      );
      response.status(201).json({ data: customer });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
  }
);

// GET /api/v1/customers - list customers
crmRouter.get(
  "/customers",
  requireAuth,
  requirePermission("crm.lead.edit"),
  async (request: Request, response: Response) => {
    try {
      const customers = await crmService.listCustomers();
      response.json({ data: customers });
    } catch {
      response.status(500).json({
        error: { code: "internal_error", message: "Failed to fetch customers" },
      });
    }
  }
);

// GET /api/v1/customers/:id - get customer
crmRouter.get(
  "/customers/:id",
  requireAuth,
  requirePermission("crm.lead.edit"),
  async (request: Request, response: Response) => {
    const { id } = request.params;
    const userId = request.auth?.user.id;
    const role = request.auth?.role.name;

    try {
      const customer = await crmService.getCustomer(String(id), userId!, role!);
      response.json({ data: customer });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
  }
);

// GET /api/v1/leads - list leads
crmRouter.get(
  "/leads",
  requireAuth,
  requirePermission("crm.lead.edit"),
  async (request: Request, response: Response) => {
    const { stage, tag, owner, cursor } = request.query;
    try {
      const leads = await crmService.listLeads(
        stage as string,
        tag as string,
        owner as string,
        cursor as string,
      );
      response.json({ items: leads, data: leads });
    } catch {
      response.status(500).json({
        error: { code: "internal_error", message: "Failed to fetch leads" },
      });
    }
  }
);

// POST /api/v1/leads - create lead
crmRouter.post(
  "/leads",
  requireAuth,
  requirePermission("crm.lead.edit"),
  async (request: Request, response: Response) => {
    const body = request.body;
    const userId = request.auth?.user.id;

    // Schema validation
    const result = z.object({
      title: z.string().trim().min(1),
      company: z.string().trim().min(1),
      stage: z.enum(["New", "Contacted", "Qualified", "Proposal Sent", "Negotiation", "Won", "Lost"]),
      value: z.string().trim().default("$0 / yr"),
      priority: z.enum(["High Priority", "Medium", "Normal", "Closed Won", "Closed Lost"]).default("Normal"),
      tag: z.string().trim().default("SMB"),
      owner: z.string().trim().default(userId ?? ""),
      expectedClose: z.string().trim().default("Next Month"),
      conversationId: z.string().optional(),
    }).safeParse(body);

    if (!result.success) {
      response.status(400).json({
        error: { code: "validation_error", message: result.error.format() },
      });
      return;
    }

    try {
      const lead = await crmService.createLead(
        result.data.title,
        result.data.company,
        result.data.stage,
        result.data.value,
        result.data.priority,
        result.data.tag,
        result.data.owner,
        result.data.conversationId ?? "",
      );
      response.status(201).json({ item: lead, data: lead });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
  }
);

// PATCH /api/v1/leads/:id - update lead
crmRouter.patch(
  "/leads/:id",
  requireAuth,
  requirePermission("crm.lead.edit"),
  async (request: Request, response: Response) => {
    const { id } = request.params;
    const updates = request.body;
    const userId = request.auth?.user.id;
    const role = request.auth?.role.name;

    try {
      const updated = await crmService.updateLead(String(id), updates, userId!, role!);
      response.json({ item: updated, data: updated });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
  }
);

// POST /api/v1/leads/:id/move - move lead to another stage
crmRouter.post(
  "/leads/:id/move",
  requireAuth,
  requirePermission("crm.lead.edit"),
  async (request: Request, response: Response) => {
    const { id } = request.params;
    const { stageId } = request.body;
    const userId = request.auth?.user.id;

    if (!stageId) {
      response.status(400).json({
        error: { code: "bad_request", message: "stageId required" },
      });
      return;
    }

    try {
      const moved = await crmService.moveLeadStage(String(id), stageId, userId!);
      response.json({ data: moved });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
  }
);

// GET /api/v1/pipeline/stages - list pipeline stages
crmRouter.get(
  "/pipeline/stages",
  requireAuth,
  requirePermission("crm.lead.edit"),
  async (request: Request, response: Response) => {
    try {
      const stages = await crmService.listPipelineStages();
      response.json({ data: stages });
    } catch {
      response.status(500).json({
        error: { code: "internal_error", message: "Failed to fetch pipeline stages" },
      });
    }
  }
);

// PATCH /api/v1/pipeline/stages/reorder - reorder pipeline stages
crmRouter.patch(
  "/pipeline/stages/reorder",
  requireAuth,
  requirePermission("crm.lead.manage"),
  async (request: Request, response: Response) => {
    const { stageIds } = request.body;
    const userId = request.auth?.user.id;

    if (!stageIds || !Array.isArray(stageIds)) {
      response.status(400).json({
        error: { code: "bad_request", message: "stageIds array required" },
      });
      return;
    }

    try {
      const reordered = await crmService.reorderPipelineStages(stageIds, userId!);
      response.json({ data: reordered });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
  }
);

// GET /api/v1/custom-fields - list custom fields
crmRouter.get(
  "/custom-fields",
  requireAuth,
  requirePermission("crm.lead.edit"),
  async (request: Request, response: Response) => {
    const includeArchived = request.query.includeArchived === "true";
    const fields = await settingsExtraService.listCustomFields(
      DEFAULT_ORGANIZATION_ID,
      includeArchived,
    );
    response.json({ data: fields, items: fields });
  },
);

// POST /api/v1/custom-fields - create custom field
crmRouter.post(
  "/custom-fields",
  requireAuth,
  requirePermission("crm.lead.manage"),
  async (request: Request, response: Response) => {
    const parsed = z
      .object({
        name: z.string().trim().min(1).max(80),
        type: z
          .union([customFieldTypeSchema, z.literal("dropdown")])
          .default("text"),
        options: z.array(z.string().trim().min(1)).max(50).optional(),
        required: z.boolean().optional(),
        showOnContact: z.boolean().optional(),
        showOnLead: z.boolean().optional(),
      })
      .safeParse(request.body);

    if (!parsed.success) {
      response.status(400).json({
        error: {
          code: "validation_error",
          message: parsed.error.issues[0]?.message ?? "Invalid custom field payload",
        },
      });
      return;
    }

    const mappedType =
      parsed.data.type === "dropdown" ? "single_select" : parsed.data.type;
    const field = await settingsExtraService.createCustomField(
      DEFAULT_ORGANIZATION_ID,
      {
        name: parsed.data.name,
        type: mappedType,
        ...(parsed.data.options ? { options: parsed.data.options } : {}),
        ...(parsed.data.required !== undefined
          ? { required: parsed.data.required }
          : {}),
        ...(parsed.data.showOnContact !== undefined
          ? { showOnContact: parsed.data.showOnContact }
          : {}),
        ...(parsed.data.showOnLead !== undefined
          ? { showOnLead: parsed.data.showOnLead }
          : {}),
      },
      request.auth!.user.id,
      request.auth!.user.email,
      request.ip || request.socket.remoteAddress || undefined,
    );
    response.status(201).json({ data: field });
  },
);

crmRouter.patch(
  "/custom-fields/reorder",
  requireAuth,
  requirePermission("crm.lead.manage"),
  async (request: Request, response: Response) => {
    const parsed = z
      .object({ fieldIds: z.array(z.string().min(1)).min(1) })
      .safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({
        error: { code: "validation_error", message: "fieldIds array required" },
      });
      return;
    }
    const items = await settingsExtraService.reorderCustomFields(
      DEFAULT_ORGANIZATION_ID,
      parsed.data.fieldIds,
      request.auth!.user.id,
      request.auth!.user.email,
      request.ip || request.socket.remoteAddress || undefined,
    );
    response.json({ data: items, items });
  },
);

crmRouter.patch(
  "/custom-fields/:id",
  requireAuth,
  requirePermission("crm.lead.manage"),
  async (request: Request, response: Response) => {
    const parsed = z
      .object({
        name: z.string().trim().min(1).max(80).optional(),
        type: customFieldTypeSchema.optional(),
        options: z.array(z.string().trim().min(1)).max(50).optional(),
        required: z.boolean().optional(),
        showOnContact: z.boolean().optional(),
        showOnLead: z.boolean().optional(),
      })
      .safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({
        error: {
          code: "validation_error",
          message: parsed.error.issues[0]?.message ?? "Invalid custom field update",
        },
      });
      return;
    }
    const cleanPatch = Object.fromEntries(
      Object.entries(parsed.data).filter(([, v]) => v !== undefined),
    );
    const updated = await settingsExtraService.updateCustomField(
      DEFAULT_ORGANIZATION_ID,
      String(request.params.id),
      cleanPatch,
      request.auth!.user.id,
      request.auth!.user.email,
      request.ip || request.socket.remoteAddress || undefined,
    );
    response.json({ data: updated });
  },
);

crmRouter.delete(
  "/custom-fields/:id",
  requireAuth,
  requirePermission("crm.lead.manage"),
  async (request: Request, response: Response) => {
    const archived = await settingsExtraService.archiveCustomField(
      DEFAULT_ORGANIZATION_ID,
      String(request.params.id),
      request.auth!.user.id,
      request.auth!.user.email,
      request.ip || request.socket.remoteAddress || undefined,
    );
    response.json({ archived: true, data: archived });
  },
);

// GET /api/v1/overview - real CRM dashboard overview
crmRouter.get(
  "/overview",
  requireAuth,
  requirePermission("crm.lead.view"),
  async (_request: Request, response: Response) => {
    const overview = await crmRepository.getOverview();
    response.json(overview);
  },
);

// GET /api/v1/contacts - list contacts with search & pagination
crmRouter.get(
  "/contacts",
  requireAuth,
  requirePermission("crm.contact.view"),
  async (request: Request, response: Response) => {
    const q =
      typeof request.query.q === "string"
        ? request.query.q.trim().toLowerCase()
        : "";
    const limit = Math.min(
      Math.max(Number(request.query.limit) || 100, 1),
      500,
    );
    const offset = Math.max(Number(request.query.offset) || 0, 0);

    let items = await crmRepository.listContacts();
    if (q) {
      items = items.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.company.toLowerCase().includes(q),
      );
    }
    const total = items.length;
    const paged = items.slice(offset, offset + limit);
    response.json({ items: paged, data: paged, total });
  },
);

// POST /api/v1/contacts - create contact
crmRouter.post(
  "/contacts",
  requireAuth,
  requirePermission("crm.contact.manage"),
  async (request: Request, response: Response) => {
    const parsed = createContactSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({
        error: {
          code: "validation_error",
          message: parsed.error.issues[0]?.message ?? "Invalid contact payload",
        },
      });
      return;
    }

    const item = await crmRepository.createContact(parsed.data);
    response.status(201).json({ item, data: item });
  },
);

// PATCH /api/v1/contacts/:id - update contact details
crmRouter.patch(
  "/contacts/:id",
  requireAuth,
  requirePermission("crm.contact.manage"),
  async (request: Request, response: Response) => {
    const updateContactSchema = createContactSchema.partial();
    const parsed = updateContactSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({
        error: {
          code: "validation_error",
          message: parsed.error.issues[0]?.message ?? "Invalid contact update",
        },
      });
      return;
    }

    const updated = await crmRepository.updateContact(
      String(request.params.id),
      Object.fromEntries(
        Object.entries(parsed.data).filter(([, v]) => v !== undefined),
      ),
    );
    if (!updated) {
      response.status(404).json({
        error: { code: "not_found", message: "Contact not found" },
      });
      return;
    }
    response.json({ item: updated, data: updated });
  },
);

// DELETE /api/v1/contacts/:id - delete contact if not linked to active conversations
crmRouter.delete(
  "/contacts/:id",
  requireAuth,
  requirePermission("crm.contact.manage"),
  async (request: Request, response: Response) => {
    const id = String(request.params.id);
    const conversations = await crmRepository.listConversations();
    if (conversations.some((c) => c.contactId === id)) {
      response.status(409).json({
        error: {
          code: "contact_in_use",
          message: "Cannot delete contact linked to existing conversations",
        },
      });
      return;
    }

    const deleted = await crmRepository.deleteContact(id);
    if (!deleted) {
      response.status(404).json({
        error: { code: "not_found", message: "Contact not found" },
      });
      return;
    }
    response.json({ deleted: true });
  },
);

// GET /api/v1/tasks - list tasks with filtering & pagination
crmRouter.get(
  "/tasks",
  requireAuth,
  requirePermission("collab.tasks.view"),
  async (request: Request, response: Response) => {
    const completedParam = request.query.completed;
    const priorityParam =
      typeof request.query.priority === "string"
        ? request.query.priority
        : undefined;
    const limit = Math.min(
      Math.max(Number(request.query.limit) || 100, 1),
      500,
    );
    const offset = Math.max(Number(request.query.offset) || 0, 0);

    let items = await crmRepository.listTasks();
    if (completedParam === "true" || completedParam === "false") {
      const wantCompleted = completedParam === "true";
      items = items.filter((t) => t.completed === wantCompleted);
    }
    if (priorityParam) {
      items = items.filter((t) => t.priority === priorityParam);
    }
    const total = items.length;
    const paged = items.slice(offset, offset + limit);
    response.json({ items: paged, data: paged, total });
  },
);

// POST /api/v1/tasks - create task
crmRouter.post(
  "/tasks",
  requireAuth,
  requirePermission("collab.tasks.manage"),
  async (request: Request, response: Response) => {
    const parsed = createTaskSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({
        error: {
          code: "validation_error",
          message: parsed.error.issues[0]?.message ?? "Invalid task payload",
        },
      });
      return;
    }

    const item = await crmRepository.createTask(parsed.data);
    response.status(201).json({ item, data: item });
  },
);

// PATCH /api/v1/tasks/:id - update task
crmRouter.patch(
  "/tasks/:id",
  requireAuth,
  requirePermission("collab.tasks.manage"),
  async (request: Request, response: Response) => {
    const parsed = updateTaskSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({
        error: {
          code: "validation_error",
          message: parsed.error.issues[0]?.message ?? "Invalid task update",
        },
      });
      return;
    }

    const item = await crmRepository.updateTask(String(request.params.id), {
      ...(parsed.data.completed !== undefined
        ? { completed: parsed.data.completed }
        : {}),
      ...(parsed.data.priority !== undefined
        ? { priority: parsed.data.priority }
        : {}),
    });
    if (!item) {
      response.status(404).json({
        error: { code: "not_found", message: "Task not found" },
      });
      return;
    }
    response.json({ item, data: item });
  },
);

// GET /api/v1/tags - list tags
crmRouter.get(
  "/tags",
  requireAuth,
  requirePermission("collab.tags.view"),
  async (_request: Request, response: Response) => {
    const items = await crmRepository.listTags();
    response.json({ items, data: items });
  },
);

// POST /api/v1/tags - create tag (prevents duplicates)
crmRouter.post(
  "/tags",
  requireAuth,
  requirePermission("collab.tags.manage"),
  async (request: Request, response: Response) => {
    const parsed = createTagSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({
        error: {
          code: "validation_error",
          message: parsed.error.issues[0]?.message ?? "Invalid tag payload",
        },
      });
      return;
    }

    const existing = await crmRepository.listTags();
    if (
      existing.some(
        (t) => t.name.toLowerCase() === parsed.data.name.trim().toLowerCase(),
      )
    ) {
      response.status(409).json({
        error: { code: "tag_exists", message: "Tag already exists" },
      });
      return;
    }

    const item = await crmRepository.createTag(parsed.data);
    response.status(201).json({ item, data: item });
  },
);

// PATCH /api/v1/tags/:id - rename/recolor tag
crmRouter.patch(
  "/tags/:id",
  requireAuth,
  requirePermission("collab.tags.manage"),
  async (request: Request, response: Response) => {
    const parsed = z
      .object({
        name: z.string().trim().min(1).max(60).optional(),
        color: z.string().trim().max(24).optional(),
      })
      .safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({
        error: { code: "validation_error", message: "Invalid tag update" },
      });
      return;
    }
    const cleanPatch = Object.fromEntries(
      Object.entries(parsed.data).filter(([, v]) => v !== undefined),
    ) as { name?: string; color?: string };
    const updated = await crmRepository.updateTag(
      String(request.params.id),
      cleanPatch,
    );
    if (!updated) {
      response.status(404).json({
        error: { code: "not_found", message: "Tag not found" },
      });
      return;
    }
    await crmRepository.addAuditLog(
      "TG",
      `Updated tag "${updated.name}"`,
      `Updated by ${request.auth!.user.email}`,
      "Tag Updated",
      { actorId: request.auth!.user.id },
    );
    response.json({ item: updated, data: updated });
  },
);

// POST /api/v1/tags/merge - merge source tag into target tag
crmRouter.post(
  "/tags/merge",
  requireAuth,
  requirePermission("collab.tags.manage"),
  async (request: Request, response: Response) => {
    const parsed = z
      .object({
        sourceId: z.string().min(1),
        targetId: z.string().min(1),
      })
      .safeParse(request.body);
    if (!parsed.success || parsed.data.sourceId === parsed.data.targetId) {
      response.status(400).json({
        error: {
          code: "validation_error",
          message: "Distinct sourceId and targetId are required",
        },
      });
      return;
    }
    const merged = await crmRepository.mergeTags(
      parsed.data.sourceId,
      parsed.data.targetId,
    );
    if (!merged) {
      response.status(404).json({
        error: { code: "not_found", message: "Source or target tag not found" },
      });
      return;
    }
    await crmRepository.addAuditLog(
      "TG",
      `Merged tag into "${merged.name}"`,
      `Merged by ${request.auth!.user.email}`,
      "Tag Merged",
      { actorId: request.auth!.user.id },
    );
    response.json({ item: merged, data: merged });
  },
);

// DELETE /api/v1/tags/:id - delete tag
crmRouter.delete(
  "/tags/:id",
  requireAuth,
  requirePermission("collab.tags.manage"),
  async (request: Request, response: Response) => {
    const deleted = await crmRepository.deleteTag(String(request.params.id));
    if (!deleted) {
      response.status(404).json({
        error: { code: "not_found", message: "Tag not found" },
      });
      return;
    }
    response.json({ deleted: true });
  },
);

// GET /api/v1/segments - list segments
crmRouter.get(
  "/segments",
  requireAuth,
  requirePermission("collab.tags.view"),
  async (_request: Request, response: Response) => {
    const items = await crmRepository.listSegments();
    response.json({ items, data: items });
  },
);

// POST /api/v1/segments - create saved segment
crmRouter.post(
  "/segments",
  requireAuth,
  requirePermission("collab.tags.manage"),
  async (request: Request, response: Response) => {
    const parsed = createSegmentSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({
        error: {
          code: "validation_error",
          message: parsed.error.issues[0]?.message ?? "Invalid segment payload",
        },
      });
      return;
    }
    const item = await crmRepository.createSegment(parsed.data);
    await crmRepository.addAuditLog(
      "SG",
      `Created segment "${item.name}"`,
      `Created by ${request.auth!.user.email}`,
      "Segment Created",
      { actorId: request.auth!.user.id },
    );
    response.status(201).json({ item, data: item });
  },
);

// PATCH /api/v1/segments/:id - update saved segment
crmRouter.patch(
  "/segments/:id",
  requireAuth,
  requirePermission("collab.tags.manage"),
  async (request: Request, response: Response) => {
    const parsed = createSegmentSchema.partial().safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({
        error: { code: "validation_error", message: "Invalid segment update" },
      });
      return;
    }
    const cleanPatch = Object.fromEntries(
      Object.entries(parsed.data).filter(([, v]) => v !== undefined),
    ) as { name?: string; rule?: string };
    const updated = await crmRepository.updateSegment(
      String(request.params.id),
      cleanPatch,
    );
    if (!updated) {
      response.status(404).json({
        error: { code: "not_found", message: "Segment not found" },
      });
      return;
    }
    response.json({ item: updated, data: updated });
  },
);

// DELETE /api/v1/segments/:id - delete segment
crmRouter.delete(
  "/segments/:id",
  requireAuth,
  requirePermission("collab.tags.manage"),
  async (request: Request, response: Response) => {
    const deleted = await crmRepository.deleteSegment(String(request.params.id));
    if (!deleted) {
      response.status(404).json({
        error: { code: "not_found", message: "Segment not found" },
      });
      return;
    }
    response.json({ deleted: true });
  },
);

// GET /api/v1/analytics - real metrics computed from CRM records
crmRouter.get(
  "/analytics",
  requireAuth,
  requirePermission("crm.lead.view"),
  async (request: Request, response: Response) => {
    const range =
      typeof request.query.range === "string" ? request.query.range : "7d";
    const [conversations, leads, tags] = await Promise.all([
      crmRepository.listConversations(),
      crmRepository.listLeads(),
      crmRepository.listTags(),
    ]);

    const totalConversations = conversations.length;
    const closedCount = conversations.filter(
      (c) => c.inboxStatus === "Closed",
    ).length;
    const resolutionRate =
      totalConversations > 0
        ? `${((closedCount / totalConversations) * 100).toFixed(1)}%`
        : "0.0%";

    const pipelineTotal = leads.reduce((sum, lead) => {
      const numeric = Number(lead.value.replace(/[^0-9.]/g, ""));
      return sum + (Number.isFinite(numeric) ? numeric : 0);
    }, 0);

    const byAgent = new Map<string, number>();
    for (const conv of conversations) {
      const agent = conv.assignedTo || "Unassigned";
      byAgent.set(agent, (byAgent.get(agent) ?? 0) + 1);
    }

    const totalTagCount = tags.reduce((s, t) => s + t.conversations, 0);
    const tagBreakdown = tags.map((t) => ({
      label: t.name,
      count: t.conversations,
      percent:
        totalTagCount > 0
          ? Math.round((t.conversations / totalTagCount) * 100)
          : 0,
    }));

    response.json({
      range,
      totalConversations,
      avgResponseTime: "—",
      resolutionRate,
      pipelineValue: `$${pipelineTotal.toLocaleString("en-US")}`,
      agentPerformance: [...byAgent.entries()].map(([name, resolved]) => ({
        name,
        role: "Agent",
        resolved,
        avgResponse: "—",
        slaScore: "—",
      })),
      tagBreakdown,
    });
  },
);

// POST /api/v1/conversations/:id/messages - send message or private note
crmRouter.post(
  "/conversations/:id/messages",
  requireAuth,
  requirePermission("inbox.view_assigned"),
  async (request: Request, response: Response) => {
    const parsed = createMessageSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({
        error: {
          code: "validation_error",
          message: parsed.error.issues[0]?.message ?? "Invalid message payload",
        },
      });
      return;
    }

    const conversationId = String(request.params.id);
    const userId = request.auth!.user.id;
    const authorName = request.auth!.user.name;

    if (conversationId.startsWith("wa:")) {
      const jid = conversationId.slice(3);
      if (!jid) {
        response.status(400).json({
          error: { code: "bad_request", message: "Invalid WhatsApp thread ID" },
        });
        return;
      }

      if (parsed.data.kind === "note") {
        const note = {
          id: randomUUID(),
          kind: "note" as const,
          text: parsed.data.text,
          author: authorName,
          time: "Just now",
        };
        response.status(201).json({ item: note, data: note });
        return;
      }

      const accounts = await whatsappManager.listAccountsForUser(userId);
      const connected = accounts.find((a) => a.status === "CONNECTED");
      if (!connected) {
        response.status(409).json({
          error: {
            code: "not_connected",
            message: "No connected WhatsApp account for current user",
          },
        });
        return;
      }

      const sent = await whatsappManager.sendTextMessage(
        connected.id,
        userId,
        jid,
        parsed.data.text,
      );
      const item = {
        id: sent.id,
        kind: "outgoing" as const,
        text: sent.content ?? parsed.data.text,
        time: "Just now",
      };
      response.status(201).json({ item, data: item });
      return;
    }

    const item = await crmRepository.addMessage(conversationId, {
      kind: parsed.data.kind,
      text: parsed.data.text,
      author: authorName,
    });
    if (!item) {
      response.status(404).json({
        error: { code: "not_found", message: "Conversation not found" },
      });
      return;
    }
    response.status(201).json({ item, data: item });
  },
);

async function handleClaimConversation(request: Request, response: Response) {
  const conversationId = String(request.params.id);
  const agentName =
    typeof request.body?.agentName === "string" && request.body.agentName.trim()
      ? request.body.agentName.trim()
      : request.auth!.user.name;

  if (conversationId.startsWith("wa:")) {
    const phone = conversationId.slice(3).replace(/:\d+@.*|@.*/, "");
    const item = {
      id: conversationId,
      contactId: phone,
      name: phone,
      initials: phone.slice(-2).toUpperCase() || "WA",
      role: "Customer",
      phone,
      email: "",
      location: "WhatsApp",
      company: "WhatsApp",
      lastMessage: "",
      time: "Just now",
      unread: 0,
      status: "online" as const,
      inboxStatus: "Open" as const,
      assignedTo: agentName,
      tags: ["WhatsApp"],
      dealSize: "$0",
      probability: "0%",
      stage: "Active",
      messages: [],
    };
    response.json({ item, data: item });
    return;
  }

  const claimed = await crmRepository.claimConversation(
    conversationId,
    agentName,
  );
  if (!claimed) {
    response.status(404).json({
      error: { code: "not_found", message: "Conversation not found" },
    });
    return;
  }
  response.json({ item: claimed, data: claimed });
}

crmRouter.patch(
  "/conversations/:id/claim",
  requireAuth,
  requirePermission("inbox.claim"),
  handleClaimConversation,
);

crmRouter.post(
  "/conversations/:id/claim",
  requireAuth,
  requirePermission("inbox.claim"),
  handleClaimConversation,
);

export { crmRouter };