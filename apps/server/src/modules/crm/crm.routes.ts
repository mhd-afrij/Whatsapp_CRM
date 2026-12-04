import { Router, type Request, type Response } from "express";
import { z } from "zod";
import {
  createContactSchema,
  createLeadSchema,
  createMessageSchema,
  createSegmentSchema,
  createTagSchema,
  createTaskSchema,
  updateLeadSchema,
  updateTaskSchema,
} from "@whatsapp-crm/shared";

import { crmRepository } from "../../db/crm.repository";

const claimSchema = z.object({ agentName: z.string().trim().min(1) });

type Handler = (request: Request, response: Response) => Promise<void>;

const route =
  (handler: Handler) =>
  (request: Request, response: Response): void => {
    handler(request, response).catch((error: unknown) => {
      console.error(
        "CRM request failed",
        error instanceof Error ? error.message : String(error),
      );
      response.status(500).json({ error: "Internal server error" });
    });
  };

function parse<T>(
  schema: z.ZodType<T>,
  value: unknown,
  response: Response,
): T | null {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    response.status(400).json({ error: "Invalid request body" });
    return null;
  }
  return parsed.data;
}

export const crmRouter = Router();

crmRouter.get(
  "/overview",
  route(async (_request, response) => {
    response.json(await crmRepository.getOverview());
  }),
);

crmRouter.get(
  "/contacts",
  route(async (_request, response) => {
    response.json({ items: await crmRepository.listContacts() });
  }),
);

crmRouter.post(
  "/contacts",
  route(async (request, response) => {
    const input = parse(createContactSchema, request.body, response);
    if (!input) return;
    response.status(201).json({ item: await crmRepository.createContact(input) });
  }),
);

crmRouter.delete(
  "/contacts/:id",
  route(async (request, response) => {
    const deleted = await crmRepository.deleteContact(String(request.params.id));
    response.status(deleted ? 200 : 404).json({ ok: deleted });
  }),
);

crmRouter.get(
  "/conversations",
  route(async (_request, response) => {
    response.json({ items: await crmRepository.listConversations() });
  }),
);

crmRouter.post(
  "/conversations/:id/messages",
  route(async (request, response) => {
    const input = parse(createMessageSchema, request.body, response);
    if (!input) return;
    const message = await crmRepository.addMessage(String(request.params.id), {
      kind: input.kind,
      text: input.text,
      author: "Alex Rivera",
    });
    if (!message) {
      response.status(404).json({ error: "Conversation not found" });
      return;
    }
    response.status(201).json({ item: message });
  }),
);

crmRouter.patch(
  "/conversations/:id/claim",
  route(async (request, response) => {
    const input = parse(claimSchema, request.body, response);
    if (!input) return;
    const conversation = await crmRepository.claimConversation(
      String(request.params.id),
      input.agentName,
    );
    if (!conversation) {
      response.status(404).json({ error: "Conversation not found" });
      return;
    }
    response.json({ item: conversation });
  }),
);

crmRouter.get(
  "/leads",
  route(async (_request, response) => {
    response.json({ items: await crmRepository.listLeads() });
  }),
);

crmRouter.post(
  "/leads",
  route(async (request, response) => {
    const input = parse(createLeadSchema, request.body, response);
    if (!input) return;
    response.status(201).json({ item: await crmRepository.createLead(input) });
  }),
);

crmRouter.patch(
  "/leads/:id",
  route(async (request, response) => {
    const input = parse(updateLeadSchema, request.body, response);
    if (!input) return;
    const lead = await crmRepository.updateLeadStage(String(request.params.id), {
      ...(input.stage ? { stage: input.stage } : {}),
      ...(input.priority ? { priority: input.priority } : {}),
    });
    if (!lead) {
      response.status(404).json({ error: "Lead not found" });
      return;
    }
    response.json({ item: lead });
  }),
);

crmRouter.get(
  "/tasks",
  route(async (_request, response) => {
    response.json({ items: await crmRepository.listTasks() });
  }),
);

crmRouter.post(
  "/tasks",
  route(async (request, response) => {
    const input = parse(createTaskSchema, request.body, response);
    if (!input) return;
    response.status(201).json({ item: await crmRepository.createTask(input) });
  }),
);

crmRouter.patch(
  "/tasks/:id",
  route(async (request, response) => {
    const input = parse(updateTaskSchema, request.body, response);
    if (!input) return;
    const task = await crmRepository.updateTask(String(request.params.id), {
      ...(typeof input.completed === "boolean"
        ? { completed: input.completed }
        : {}),
      ...(input.priority ? { priority: input.priority } : {}),
    });
    if (!task) {
      response.status(404).json({ error: "Task not found" });
      return;
    }
    response.json({ item: task });
  }),
);

crmRouter.get(
  "/tags",
  route(async (_request, response) => {
    response.json({ items: await crmRepository.listTags() });
  }),
);

crmRouter.post(
  "/tags",
  route(async (request, response) => {
    const input = parse(createTagSchema, request.body, response);
    if (!input) return;
    response.status(201).json({ item: await crmRepository.createTag(input) });
  }),
);

crmRouter.delete(
  "/tags/:id",
  route(async (request, response) => {
    const deleted = await crmRepository.deleteTag(String(request.params.id));
    response.status(deleted ? 200 : 404).json({ ok: deleted });
  }),
);

crmRouter.get(
  "/segments",
  route(async (_request, response) => {
    response.json({ items: await crmRepository.listSegments() });
  }),
);

crmRouter.post(
  "/segments",
  route(async (request, response) => {
    const input = parse(createSegmentSchema, request.body, response);
    if (!input) return;
    response
      .status(201)
      .json({ item: await crmRepository.createSegment(input) });
  }),
);

crmRouter.delete(
  "/segments/:id",
  route(async (request, response) => {
    const deleted = await crmRepository.deleteSegment(String(request.params.id));
    response.status(deleted ? 200 : 404).json({ ok: deleted });
  }),
);

crmRouter.get(
  "/audit-logs",
  route(async (_request, response) => {
    response.json({ items: await crmRepository.listAuditLogs() });
  }),
);
