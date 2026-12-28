import { doubleCsrf } from "csrf-csrf";
import type { NextFunction, Request, Response } from "express";

import { env } from "../config/env";
import { AppError } from "../modules/auth/errors";

export const CSRF_COOKIE_NAME = "crm_csrf";
export const CSRF_HEADER_NAME = "x-csrf-token";

const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function isCrossSiteDeployment(): boolean {
  try {
    return new URL(env.WEB_URL).origin !== new URL(env.API_URL).origin;
  } catch {
    return false;
  }
}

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

function getCsrfCookieOptions() {
  const isProd = env.NODE_ENV === "production";
  const crossSite = isProd && isCrossSiteDeployment();
  return {
    httpOnly: false,
    secure: isProd,
    sameSite: (crossSite ? "none" : "lax") as "none" | "lax",
    path: "/",
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}

const { generateCsrfToken: generateSignedCsrfToken, doubleCsrfProtection } =
  doubleCsrf({
    getSecret: () =>
      env.JWT_ACCESS_SECRET ?? "synthetix-dev-csrf-secret-change-in-production",
    getSessionIdentifier: (request: Request) => {
      const cookies = (
        request as Request & { cookies?: Record<string, string> }
      ).cookies;
      return cookies?.crm_session || cookies?.crm_refresh || "";
    },
    cookieName: CSRF_COOKIE_NAME,
    cookieOptions: getCsrfCookieOptions(),
    getCsrfTokenFromRequest: (request: Request) => {
      const raw = request.headers[CSRF_HEADER_NAME];
      if (typeof raw !== "string") return undefined;
      return raw.includes("|") ? raw.split("|")[0] : raw;
    },
    errorConfig: {
      statusCode: 403,
      message: "Invalid or missing CSRF token",
      code: "csrf_invalid",
    },
    skipCsrfProtection: (request: Request) => {
      const cookies = (
        request as Request & { cookies?: Record<string, string> }
      ).cookies;
      const hasSessionCookie = Boolean(
        cookies?.crm_session || cookies?.crm_refresh,
      );
      const hasBearer = Boolean(
        request.headers.authorization?.startsWith("Bearer "),
      );

      return (
        request.path === "/api/v1/auth/login" ||
        request.path === "/api/v1/webhooks/whatsapp" ||
        (!hasSessionCookie && hasBearer) ||
        !hasSessionCookie
      );
    },
  });

export function generateCsrfToken(request: Request, response: Response): string {
  return generateSignedCsrfToken(request, response, {
    overwrite: true,
    cookieOptions: getCsrfCookieOptions(),
  });
}

/**
 * Verifies Origin/Referer on state-changing requests against configured frontend origins
 * before double-submit CSRF validation runs.
 */
export function csrfOriginCheck(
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

  next();
}

export { doubleCsrfProtection };
