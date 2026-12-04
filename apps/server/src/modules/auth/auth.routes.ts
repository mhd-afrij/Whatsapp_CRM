import { Router, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";

import { env } from "../../config/env";
import { AppError } from "./errors";
import { requireAuth } from "./auth.middleware";
import {
  acceptInvitation,
  login,
  logout,
  refresh,
  refreshTokenTtlMs,
  requestPasswordReset,
  resetPassword,
  toPublicUser,
} from "./auth.service";

const REFRESH_COOKIE = "refresh_token";
const REFRESH_COOKIE_PATH = "/api/v1/auth";

function setRefreshCookie(response: Response, token: string): void {
  response.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: REFRESH_COOKIE_PATH,
    maxAge: refreshTokenTtlMs(),
  });
}

function readRefreshToken(request: {
  cookies?: Record<string, unknown>;
  body?: unknown;
}): string {
  const body = request.body as { refreshToken?: unknown } | undefined;
  const fromBody =
    typeof body?.refreshToken === "string" ? body.refreshToken : undefined;
  const fromCookie =
    typeof request.cookies?.[REFRESH_COOKIE] === "string"
      ? (request.cookies[REFRESH_COOKIE] as string)
      : undefined;
  const token = fromBody ?? fromCookie;
  if (!token) {
    throw new AppError(401, "invalid_refresh_token", "Refresh token required");
  }
  return token;
}

const emailSchema = z.string().trim().email();
const tokenSchema = z.string().trim().min(1);

export function createAuthRouter(options: { loginRateLimitMax: number }): Router {
  const router = Router();

  const loginLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: options.loginRateLimitMax,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many login attempts", code: "rate_limited" },
  });

  router.post("/login", loginLimiter, async (request, response) => {
    const body = z
      .object({ email: emailSchema, password: z.string().min(1) })
      .parse(request.body);
    const session = await login(body.email, body.password);
    setRefreshCookie(response, session.refreshToken);
    response.json(session);
  });

  router.post("/refresh", async (request, response) => {
    const session = await refresh(readRefreshToken(request));
    setRefreshCookie(response, session.refreshToken);
    response.json(session);
  });

  router.post("/logout", async (request, response) => {
    const token = readRefreshToken(request);
    await logout(token);
    response.clearCookie(REFRESH_COOKIE, { path: REFRESH_COOKIE_PATH });
    response.status(204).end();
  });

  router.post("/password-reset/request", async (request, response) => {
    const body = z.object({ email: emailSchema }).parse(request.body);
    await requestPasswordReset(body.email);
    response.status(204).end();
  });

  router.post("/password-reset/confirm", async (request, response) => {
    const body = z
      .object({ token: tokenSchema, password: z.string().min(1) })
      .parse(request.body);
    await resetPassword(body.token, body.password);
    response.status(204).end();
  });

  router.post("/invitations/accept", async (request, response) => {
    const body = z
      .object({
        token: tokenSchema,
        name: z.string().trim().min(1).max(120),
        password: z.string().min(1),
      })
      .parse(request.body);
    const session = await acceptInvitation(
      body.token,
      body.name,
      body.password,
    );
    setRefreshCookie(response, session.refreshToken);
    response.status(201).json(session);
  });

  router.get("/me", requireAuth, (request, response) => {
    const auth = request.auth!;
    response.json({ user: toPublicUser(auth.user, auth.role) });
  });

  return router;
}
