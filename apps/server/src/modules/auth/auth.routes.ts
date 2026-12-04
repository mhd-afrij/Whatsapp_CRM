import { Router, type Request, type Response } from "express";
import { loginRequestSchema } from "@whatsapp-crm/shared";

import {
  authenticateUser,
  signSessionToken,
  verifySessionToken,
} from "./auth.service";

export const authRouter = Router();

function extractToken(request: Request): string | null {
  const authHeader = request.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  const cookieHeader = request.headers.cookie;
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === "crm_session") {
      return decodeURIComponent(rest.join("="));
    }
  }
  return null;
}

authRouter.post("/login", async (request: Request, response: Response) => {
  const parsed = loginRequestSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: "Invalid email or password format" });
    return;
  }

  const user = await authenticateUser(
    parsed.data.email,
    parsed.data.password,
  );
  if (!user) {
    response.status(401).json({ error: "Invalid work email or password" });
    return;
  }

  const token = signSessionToken(user);
  const maxAgeMs = parsed.data.rememberDevice
    ? 1000 * 60 * 60 * 24 * 30
    : 1000 * 60 * 60 * 24 * 7;

  response.cookie("crm_session", token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeMs,
  });

  response.status(200).json({ user, token });
});

authRouter.post("/logout", (_request: Request, response: Response) => {
  response.clearCookie("crm_session", { path: "/" });
  response.status(200).json({ ok: true });
});

authRouter.get("/me", (request: Request, response: Response) => {
  const token = extractToken(request);
  if (!token) {
    response.status(401).json({ error: "Not authenticated" });
    return;
  }
  const user = verifySessionToken(token);
  if (!user) {
    response.status(401).json({ error: "Session expired" });
    return;
  }
  response.status(200).json({ user });
});
