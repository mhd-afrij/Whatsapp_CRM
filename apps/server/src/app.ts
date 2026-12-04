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
import { createAuthRouter } from "./modules/auth/auth.routes";
import { AppError } from "./modules/auth/errors";
import {
  healthRouter,
  livenessRouter,
} from "./modules/health/health.routes";
import { createRolesRouter } from "./modules/roles/roles.routes";
import { createUsersRouter } from "./modules/users/users.routes";

export interface AppOptions {
  loginRateLimitMax?: number;
}

export function createApp(options: AppOptions = {}) {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.SOCKET_IO_CORS_ORIGIN,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());

  app.use("/health", livenessRouter);
  app.use("/api/v1/health", healthRouter);
  app.use(
    "/api/v1/auth",
    createAuthRouter({
      loginRateLimitMax: options.loginRateLimitMax ?? env.LOGIN_RATE_LIMIT_MAX,
    }),
  );
  app.use("/api/v1/users", createUsersRouter());
  app.use("/api/v1/roles", createRolesRouter());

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
