import type { Request } from "express";

import { AppError } from "../modules/auth/errors";

export function routeParam(request: Request, name: string): string {
  const value = request.params[name];
  if (typeof value !== "string" || value.length === 0) {
    throw new AppError(400, "invalid_request", `Missing ${name}`);
  }
  return value;
}
