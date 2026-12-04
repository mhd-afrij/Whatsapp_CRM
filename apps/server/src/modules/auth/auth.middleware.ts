import type { NextFunction, Request, Response } from "express";

import { repositories } from "../../data";
import { AppError } from "./errors";
import { verifyAccessToken } from "./tokens";

export async function requireAuth(
  request: Request,
  _response: Response,
  next: NextFunction,
): Promise<void> {
  const header = request.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    next(new AppError(401, "unauthenticated", "Authentication required"));
    return;
  }

  const claims = await verifyAccessToken(header.slice("Bearer ".length));
  const now = new Date();

  const [user, familyActive, role] = await Promise.all([
    repositories.users.findById(claims.userId),
    repositories.refreshTokens.isFamilyActive(claims.familyId, now),
    repositories.roles.findById(claims.roleId),
  ]);

  if (!user || user.status !== "active" || !familyActive || !role) {
    next(new AppError(401, "unauthenticated", "Authentication required"));
    return;
  }

  request.auth = {
    user,
    role,
    familyId: claims.familyId,
    permissions: claims.permissions,
  };
  next();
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
