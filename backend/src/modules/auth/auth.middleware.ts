import type { NextFunction, Request, Response } from "express";

import { AppError } from "./errors";
import { authenticateRawToken } from "./authenticate";

export async function requireAuth(
  request: Request,
  _response: Response,
  next: NextFunction,
): Promise<void> {
  const header = request.headers.authorization;
  const bearerToken = header?.startsWith("Bearer ")
    ? header.slice("Bearer ".length)
    : undefined;
  const cookieToken = (request as Request & { cookies?: Record<string, string> }).cookies?.crm_session;

  try {
    request.auth = await authenticateRawToken(bearerToken || cookieToken);
    next();
  } catch (error) {
    next(error);
  }
}

export function requirePermission(permission: string) {
  return (request: Request, _response: Response, next: NextFunction): void => {
    if (!request.auth) {
      next(new AppError(401, "unauthenticated", "Authentication required"));
      return;
    }
    if (!request.auth.permissions.includes(permission)) {
      next(new AppError(403, "forbidden", "Insufficient permission"));
      return;
    }
    next();
  };
}
