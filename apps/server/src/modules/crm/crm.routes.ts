import { Router, type Request, type Response } from "express";
import { crmService } from "./crm.service";
import { requireAuth, requirePermission } from "../auth/auth.middleware";
import { getErrorDetails } from "../auth/errors";
import { z } from "zod";
import { apiRateLimiter } from "../../middleware/rate-limit";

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
      response.json({ data: leads });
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
      response.status(201).json({ data: lead });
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
      response.json({ data: updated });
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
    try {
      const fields = await crmService.listCustomFields();
      response.json({ data: fields });
    } catch {
      response.status(500).json({
        error: { code: "internal_error", message: "Failed to fetch custom fields" },
      });
    }
  }
);

// POST /api/v1/custom-fields - create custom field
crmRouter.post(
  "/custom-fields",
  requireAuth,
  requirePermission("crm.lead.manage"),
  async (request: Request, response: Response) => {
    const { name, type, required } = request.body;

    if (!name) {
      response.status(400).json({
        error: { code: "bad_request", message: "field name required" },
      });
      return;
    }

    try {
      const field = await crmService.createCustomField(
        name,
        type as "text" | "number" | "date" | "dropdown",
        required,
      );
      response.status(201).json({ data: field });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
  }
);

export { crmRouter };