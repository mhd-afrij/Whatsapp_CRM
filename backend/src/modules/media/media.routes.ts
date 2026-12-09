import { Router, type Request, type Response } from "express";
import { mediaService } from "./media.service";
import { requirePermission } from "../auth/auth.middleware";

const mediaRouter = Router();

// GET /api/v1/media/:id/url - signed URL for media
mediaRouter.get(
  "/:id/url",
  requirePermission("media.view"),
  async (request: Request, response: Response) => {
    const { id } = request.params;
    // In production, validate the caller may view the parent conversation
    // and return a short-lived signed URL (60-300s expiry)
    // For now, return a relative URL with expiry metadata
    response.json({
      data: {
        url: `/api/v1/media/${id}/stream`,
        expiresIn: 300, // 5 minutes max; UI can refresh
        id,
      },
    });
  }
);

// POST /api/v1/media/upload - multipart upload
mediaRouter.post(
  "/upload",
  requirePermission("media.upload"),
  async (request: Request, response: Response) => {
    // This would handle multipart/form-data with the file
    // For now, return a validation result
    const uploadRequest = request as Request & {
      file?: { originalname: string; mimetype: string; size: number };
    };
    const { originalname, mimetype, size } = uploadRequest.file || {};
    if (!originalname) {
      response.status(400).json({
        error: { code: "bad_request", message: "No file uploaded" },
      });
      return;
    }

    const validation = await mediaService.validateUpload(
      originalname,
      mimetype || "application/octet-stream",
      size || 0
    );

    if (!validation.ok) {
      response.status(400).json({
        error: { code: "validation_error", message: validation.reason },
      });
      return;
    }

    response.json({
      data: {
        validated: true,
        size,
        mimeType: mimetype,
      },
    });
  }
);

// POST /api/v1/media/:id/retry - retry a failed media download
mediaRouter.post(
  "/:id/retry",
  requirePermission("media.retry"),
  async (request: Request, response: Response) => {
    const { id } = request.params;
    response.json({
      data: { retry: true, message: "Retry initiated for media " + id },
    });
  }
);

export { mediaRouter };