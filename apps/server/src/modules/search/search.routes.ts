import { Router, type Request, type Response } from "express";
import { searchService, type SearchType } from "./search.service";
import { requireAuth, requirePermission } from "../auth/auth.middleware";
import { apiRateLimiter } from "../../middleware/rate-limit";

const searchRouter = Router();
searchRouter.use(apiRateLimiter);

// GET /api/v1/search - global search
searchRouter.get(
  "/",
  requireAuth,
  requirePermission("search.view"),
  async (request: Request, response: Response) => {
    const { q, types } = request.query;

    if (!q || typeof q !== "string") {
      response.status(400).json({
        error: { code: "bad_request", message: "query parameter 'q' required" },
      });
      return;
    }

    const userId = request.auth?.user.id;
    const userRole = request.auth?.role.name;

    const typeArray: SearchType[] = Array.isArray(types)
      ? (types as SearchType[])
      : typeof types === "string"
        ? ([types] as SearchType[])
        : ["messages", "customers", "contacts"];

    try {
      const results = await searchService.query(
        q,
        typeArray,
        userId!,
        userRole!
      );
      response.json({ data: results });
    } catch {
      response.status(500).json({
        error: { code: "internal_error", message: "Search failed" },
      });
    }
  }
);

export { searchRouter };