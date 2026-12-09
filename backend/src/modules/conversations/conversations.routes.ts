import { Router, type Request, type Response } from "express";
import { conversationsService } from "./conversations.service";
import { requireAuth, requirePermission } from "../auth/auth.middleware";
import { getErrorDetails } from "../auth/errors";
import { apiRateLimiter } from "../../middleware/rate-limit";

const conversationsRouter = Router();
conversationsRouter.use(apiRateLimiter);

// GET /api/v1/conversations - list conversations with filters
conversationsRouter.get(
  "/",
  requireAuth,
  requirePermission("inbox.view_assigned"),
  async (request: Request, response: Response) => {
    const filters = {
      tab: request.query.tab as "Mine" | "Unassigned" | "All",
      status: request.query.status as "Open" | "Pending" | "Closed",
      assignee: request.query.assignee as string,
      tag: request.query.tag as string,
      cursor: request.query.cursor as string,
    };

    try {
      const conversations = await conversationsService.list(filters);
      response.json({ data: conversations });
    } catch {
      response.status(500).json({
        error: { code: "internal_error", message: "Failed to fetch conversations" },
      });
    }
  }
);

// GET /api/v1/conversations/:id - get conversation detail
conversationsRouter.get(
  "/:id",
  requireAuth,
  requirePermission("inbox.view_assigned"),
  async (request: Request, response: Response) => {
    const { id } = request.params;
    const userId = request.auth?.user.id;
    const role = request.auth?.role.name;

    try {
      const conversation = await conversationsService.get(
        String(id),
        userId!,
        role!
      );
      response.json({ data: conversation });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
  }
);

// POST /api/v1/conversations/:id/claim - claim a conversation
conversationsRouter.post(
  "/:id/claim",
  requireAuth,
  requirePermission("inbox.assign"),
  async (request: Request, response: Response) => {
    const { id } = request.params;
    const userId = request.auth?.user.id;
    const role = request.auth?.role.name;

    try {
      const claimed = await conversationsService.claim(String(id), userId!, role!);
      response.json({ data: claimed });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
  }
);

// POST /api/v1/conversations/:id/assign - assign conversation to user
conversationsRouter.post(
  "/:id/assign",
  requireAuth,
  requirePermission("inbox.assign"),
  async (request: Request, response: Response) => {
    const { id } = request.params;
    const { userId } = request.body;
    const requestingUserId = request.auth?.user.id;
    const role = request.auth?.role.name;

    if (!userId) {
      response.status(400).json({
        error: { code: "bad_request", message: "userId required" },
      });
      return;
    }

    try {
      const assigned = await conversationsService.assign(
        String(id),
        userId,
        requestingUserId!,
        role!
      );
      response.json({ data: assigned });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
  }
);

// POST /api/v1/conversations/:id/unassign - unassign conversation
conversationsRouter.post(
  "/:id/unassign",
  requireAuth,
  requirePermission("inbox.assign"),
  async (request: Request, response: Response) => {
    const { id } = request.params;
    const userId = request.auth?.user.id;
    const role = request.auth?.role.name;

    try {
      const unassigned = await conversationsService.unassign(String(id), userId!, role!);
      response.json({ data: unassigned });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
  }
);

// PATCH /api/v1/conversations/:id - update conversation
conversationsRouter.patch(
  "/:id",
  requireAuth,
  requirePermission("inbox.view_all"),
  async (request: Request, response: Response) => {
    const { id } = request.params;
    const updates = request.body;
    const role = request.auth?.role.name;

    try {
      const updated = await conversationsService.update(
        String(id),
        updates,
        role!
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

// POST /api/v1/conversations/:id/read - mark conversation as read
conversationsRouter.post(
  "/:id/read",
  requireAuth,
  requirePermission("inbox.view_assigned"),
  async (request: Request, response: Response) => {
    const { id } = request.params;
    const userId = request.auth?.user.id;

    try {
      const marked = await conversationsService.markRead(String(id), userId!);
      response.json({ data: marked });
    } catch (err) {
      const error = getErrorDetails(err);
      response.status(error.status).json({
        error: { code: error.code, message: error.message },
      });
    }
  }
);

// GET /api/v1/conversations/:id/messages - get messages with cursor pagination
conversationsRouter.get(
  "/:id/messages",
  requireAuth,
  requirePermission("inbox.view_assigned"),
  async (request: Request, response: Response) => {
    const { id } = request.params;
    const cursor = request.query.cursor as string;
    const limit = Number(request.query.limit) || 50;

    try {
      const messages = await conversationsService.getMessages(
        String(id),
        cursor,
        limit
      );
      response.json({ data: messages });
    } catch {
      response.status(500).json({
        error: { code: "internal_error", message: "Failed to fetch messages" },
      });
    }
  }
);

export { conversationsRouter };