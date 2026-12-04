import cors from "cors";
import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import helmet from "helmet";

import { env } from "./config/env";
import { authRouter } from "./modules/auth/auth.routes";
import { crmRouter } from "./modules/crm/crm.routes";
import {
  healthRouter,
  livenessRouter,
} from "./modules/health/health.routes";

export function createApp() {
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

  app.use("/health", livenessRouter);
  app.use("/api/v1/health", healthRouter);
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1", crmRouter);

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
      console.error(
        "Unhandled request error",
        error instanceof Error ? error.name : "UnknownError",
      );
      response.status(500).json({ error: "Internal server error" });
    },
  );

  return app;
}
