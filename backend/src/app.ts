import cookieParser from "cookie-parser";
import cors from "cors";
import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import helmet from "helmet";
import { ZodError } from "zod";

import { env } from "./config/env";
import { csrfProtection } from "./middleware/csrf";
import { AppError } from "./modules/auth/errors";
import { authRouter } from "./modules/auth/auth.routes";
import { auditRouter } from "./modules/audit/audit.routes";
import { crmRouter } from "./modules/crm/crm.routes";
import { settingsRouter } from "./modules/settings/settings.routes";
import { whatsappMultiRouter } from "./modules/whatsapp/whatsapp-multi.routes";
import {
  healthRouter,
  livenessRouter,
} from "./modules/health/health.routes";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
  app.use(
    cors({
      origin: env.SOCKET_IO_CORS_ORIGIN,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "35mb" }));
  app.use(cookieParser());
  app.use(csrfProtection);

  app.use("/health", livenessRouter);
  app.use("/api/v1/health", healthRouter);
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/audit-logs", auditRouter);
  app.use("/api/v1/settings", settingsRouter);
  app.use("/api/v1", crmRouter);
  app.use("/api/whatsapp", whatsappMultiRouter);

  app.use((_request: Request, response: Response) => {
    response.status(404).json({ error: "Not found" });
  });

  app.use(
    (
      error: unknown,
      _request: Request,
      response: Response,
      _next: NextFunction,
    ) => {
      if (error instanceof AppError) {
        response
          .status(error.status)
          .json({ error: error.message, code: error.code });
        return;
      }

      if (error instanceof ZodError) {
        response.status(400).json({
          error: error.issues[0]?.message ?? "Invalid request",
          code: "invalid_request",
        });
        return;
      }

      if (
        error instanceof SyntaxError &&
        (error as { type?: string }).type === "entity.parse.failed"
      ) {
        response
          .status(400)
          .json({ error: "Invalid JSON body", code: "invalid_json" });
        return;
      }

      console.error(
        "Unhandled request error",
        error instanceof Error ? error.name : "UnknownError",
      );
      response.status(500).json({ error: "Internal server error" });
    },
  );

  return app;
}
