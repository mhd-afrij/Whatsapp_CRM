import { randomBytes, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";

import { env } from "../config/env";
import { AppError } from "../modules/auth/errors";

export const CSRF_COOKIE_NAME = "crm_csrf";
export const CSRF_HEADER_NAME = "x-csrf-token";

const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function allowedOrigins(): Set<string> {
  const origins = new Set<string>();
  for (const candidate of [env.WEB_URL, env.SOCKET_IO_CORS_ORIGIN]) {
    if (!candidate) continue;
    try {
      origins.add(new URL(candidate).origin);
    } catch {
      // Ignore malformed env URL
    }
  }
  return origins;
}

function safeEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  if (aBuf.length !== bBuf.length) return false;
  return timingSafeEqual(aBuf, bBuf);
}

export function generateCsrfToken(): string {
  return randomBytes(32).toString("base64url");
}

function requestOrigin(request: Request): string | null {
  const originHeader = request.headers.origin;
  if (typeof originHeader === "string" && originHeader.trim()) {
    try {
      return new URL(originHeader).origin;
    } catch {
      return "__invalid__";
    }
  }
  const refererHeader = request.headers.referer;
  if (typeof refererHeader === "string" && refererHeader.trim()) {
    try {
      return new URL(refererHeader).origin;
    } catch {
      return "__invalid__";
    }
  }
  return null;
}

/**
 * Protects cookie-authenticated state-changing endpoints using:
 * 1) Origin/Referer verification against configured frontend origins.
 * 2) Double-submit CSRF token validation (crm_csrf cookie vs X-CSRF-Token header).
 *
 * Requests authenticating purely via `Authorization: Bearer` (without session
 * cookies) are exempt from double-submit CSRF checks.
 */
export function csrfProtection(
  request: Request,
  _response: Response,
  next: NextFunction,
): void {
  if (!STATE_CHANGING_METHODS.has(request.method.toUpperCase())) {
    next();
    return;
  }

  const origin = requestOrigin(request);
  if (origin && !allowedOrigins().has(origin)) {
    next(new AppError(403, "csrf_origin_mismatch", "Cross-origin request blocked"));
    return;
  }

  const cookies = (request as Request & { cookies?: Record<string, string> })
    .cookies;
  const hasSessionCookie = Boolean(
    cookies?.crm_session || cookies?.crm_refresh,
  );
  const hasBearer = Boolean(
    request.headers.authorization?.startsWith("Bearer "),
  );

  // Initial login has no session cookie yet; Bearer-only API clients are not
  // vulnerable to ambient cookie CSRF.
  if (
    request.path === "/api/v1/auth/login" ||
    (!hasSessionCookie && hasBearer) ||
    !hasSessionCookie
  ) {
    next();
    return;
  }

  const cookieToken = cookies?.[CSRF_COOKIE_NAME];
  const headerToken = request.headers[CSRF_HEADER_NAME];
  if (
    typeof cookieToken !== "string" ||
    typeof headerToken !== "string" ||
    !cookieToken ||
    !headerToken ||
    !safeEqual(cookieToken, headerToken)
  ) {
    next(new AppError(403, "csrf_invalid", "Invalid or missing CSRF token"));
    return;
  }

  next();
}
