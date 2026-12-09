import { Router, type Request, type Response } from "express";
import { collaborationService, type TaskStatus } from "./collaboration.service";
import { requireAuth, requirePermission } from "../auth/auth.middleware";
import { getErrorDetails } from "../auth/errors";
import { apiRateLimiter } from "../../middleware/rate-limit";

const collaborationRouter = Router();
collaborationRouter.use(apiRateLimiter);

// POST /api/v1/notes - create note
collaborationRouter.post(
  "/notes",
  requireAuth,
  requirePermission("collab.notes.manage"),
  async (request: Request, response: Response) => {
    const { entityType, entityId, body } = request.body;
    const userId = request.auth?.user.id;

    if (!entityType || !entityId || !body) {
      response.status(400).json({
        error: { code: "bad_request", message: "entityType, entityId and body required" },
      });
      return;
    }

    try {
      const note = await collaborationService.createNote(
        entityType,
        entityId,
        body,
        userId!
      );
      response.status(201).json({ data: note });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
  }
);

// GET /api/v1/notes - get notes for entity
collaborationRouter.get(
  "/notes",
  requireAuth,
  requirePermission("collab.notes.view"),
  async (request: Request, response: Response) => {
    const { entityType, entityId } = request.query;

    if (!entityType || !entityId) {
      response.status(400).json({
        error: { code: "bad_request", message: "entityType and entityId required" },
      });
      return;
    }

    try {
      const notes = await collaborationService.getNotes(
        entityType as "conversation" | "customer" | "lead" | "contact",
        entityId as string
      );
      response.json({ data: notes });
    } catch {
      response.status(500).json({
        error: { code: "internal_error", message: "Failed to fetch notes" },
      });
    }
  }
);

// DELETE /api/v1/notes/:id - delete note
collaborationRouter.delete(
  "/notes/:id",
  requireAuth,
  requirePermission("collab.notes.manage"),
  async (request: Request, response: Response) => {
    const { id } = request.params;
    const userId = request.auth?.user.id;

    try {
      await collaborationService.deleteNote(String(id), userId!);
      response.json({ data: { deleted: true } });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
  }
);

// GET /api/v1/tasks - list tasks
collaborationRouter.get(
  "/tasks",
  requireAuth,
  requirePermission("collab.tasks.view"),
  async (request: Request, response: Response) => {
    const { status, assignee } = request.query;

    try {
      const tasks = await collaborationService.getTasks({
        status: status as TaskStatus,
        assignee: assignee as string,
      });
      response.json({ data: tasks });
    } catch {
      response.status(500).json({
        error: { code: "internal_error", message: "Failed to fetch tasks" },
      });
    }
  }
);

// POST /api/v1/tasks - create task
collaborationRouter.post(
  "/tasks",
  requireAuth,
  requirePermission("collab.tasks.manage"),
  async (request: Request, response: Response) => {
    const { title, entityType, entityId, assigneeId, dueAt, priority } = request.body;
    if (!title || !entityType || !entityId || !dueAt) {
      response.status(400).json({
        error: { code: "bad_request", message: "title, entityType, entityId and dueAt required" },
      });
      return;
    }

    try {
      const task = await collaborationService.createTask(
        title,
        entityType,
        entityId,
        assigneeId,
        new Date(dueAt),
        priority
      );
      response.status(201).json({ data: task });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
  }
);

// PATCH /api/v1/tasks/:id - update task
collaborationRouter.patch(
  "/tasks/:id",
  requireAuth,
  requirePermission("collab.tasks.manage"),
  async (request: Request, response: Response) => {
    const { id } = request.params;
    const { completed } = request.body;
    const userId = request.auth?.user.id;

    try {
      if (completed) {
        const task = await collaborationService.completeTask(String(id), userId!);
        response.json({ data: task });
      } else {
        const task = await collaborationService.reopenTask(String(id));
        response.json({ data: task });
      }
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
  }
);

// POST /api/v1/tasks/:id/reopen - reopen task
collaborationRouter.post(
  "/tasks/:id/reopen",
  requireAuth,
  requirePermission("collab.tasks.manage"),
  async (request: Request, response: Response) => {
    const { id } = request.params;

    try {
      const task = await collaborationService.reopenTask(String(id));
      response.json({ data: task });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
  }
);

// GET /api/v1/tags - list tags
collaborationRouter.get(
  "/tags",
  requireAuth,
  requirePermission("collab.tags.view"),
  async (request: Request, response: Response) => {
    try {
      const tags = await collaborationService.getTags();
      response.json({ data: tags });
    } catch {
      response.status(500).json({
        error: { code: "internal_error", message: "Failed to fetch tags" },
      });
    }
  }
);

// POST /api/v1/tags - create tag
collaborationRouter.post(
  "/tags",
  requireAuth,
  requirePermission("collab.tags.manage"),
  async (request: Request, response: Response) => {
    const { name, color } = request.body;

    if (!name) {
      response.status(400).json({
        error: { code: "bad_request", message: "tag name required" },
      });
      return;
    }

    try {
      const tag = await collaborationService.createTag(name, color);
      response.status(201).json({ data: tag });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
  }
);

// POST /api/v1/tags/merge - merge tags
collaborationRouter.post(
  "/tags/merge",
  requireAuth,
  requirePermission("collab.tags.manage"),
  async (request: Request, response: Response) => {
    const { sourceTagId, targetTagId } = request.body;
    const userId = request.auth?.user.id;

    if (!sourceTagId || !targetTagId) {
      response.status(400).json({
        error: { code: "bad_request", message: "sourceTagId and targetTagId required" },
      });
      return;
    }

    try {
      await collaborationService.mergeTags(sourceTagId, targetTagId, userId!);
      response.json({ data: { success: true } });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
  }
);

// POST /api/v1/entities/:type/:id/tags - add tag to entity
collaborationRouter.post(
  "/entities/:type/:id/tags",
  requireAuth,
  requirePermission("collab.tags.manage"),
  async (request: Request, response: Response) => {
    const { type, id } = request.params;
    const { tagId } = request.body;
    if (!tagId) {
      response.status(400).json({
        error: { code: "bad_request", message: "tagId required" },
      });
      return;
    }

    try {
      await collaborationService.addEntityTag(
        type as "conversation" | "customer" | "lead" | "contact",
        id as string,
        tagId
      );
      response.json({ data: { success: true } });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
  }
);

// DELETE /api/v1/entities/:type/:id/tags - remove tag from entity
collaborationRouter.delete(
  "/entities/:type/:id/tags",
  requireAuth,
  requirePermission("collab.tags.manage"),
  async (request: Request, response: Response) => {
    const { type, id } = request.params;
    const { tagId } = request.body;
    if (!tagId) {
      response.status(400).json({
        error: { code: "bad_request", message: "tagId required" },
      });
      return;
    }

    try {
      await collaborationService.removeEntityTag(
        type as "conversation" | "customer" | "lead" | "contact",
        id as string,
        tagId
      );
      response.json({ data: { success: true } });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
  }
);

export { collaborationRouter };