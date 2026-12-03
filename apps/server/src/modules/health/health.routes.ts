import { Router } from "express";

import { getLiveness, getReadiness } from "./health.controller";

export const livenessRouter = Router();
livenessRouter.get("/", getLiveness);

export const healthRouter = Router();
healthRouter.get("/", getReadiness);
