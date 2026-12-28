import type { Request } from "express";
import rateLimit, { ipKeyGenerator, MemoryStore } from "express-rate-limit";

import { env } from "../config/env";

interface RateLimitOptions {
  windowMs: number;
  max: number;
  keyPrefix: string;
  enforceInTest?: boolean;
}

const stores: MemoryStore[] = [];

export function resetRateLimits(): void {
  for (const store of stores) {
    store.resetAll();
  }
}

function getClientKey(request: Request, keyPrefix: string): string {
  const auth = (
    request as Request & {
      auth?: { userId?: string; organizationId?: string };
    }
  ).auth;
  if (auth?.userId) {
    const orgPart = auth.organizationId ? `org:${auth.organizationId}:` : "";
    return `${keyPrefix}:${orgPart}user:${auth.userId}`;
  }
  const ip = request.ip || request.socket.remoteAddress || "127.0.0.1";
  return `${keyPrefix}:ip:${ipKeyGenerator(ip)}`;
}

export function createRateLimiter(options: RateLimitOptions) {
  const store = new MemoryStore();
  stores.push(store);
  const retryAfterSeconds = String(Math.max(1, Math.ceil(options.windowMs / 1000)));

  return rateLimit({
    windowMs: options.windowMs,
    limit: options.max,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    store,
    keyGenerator: (request: Request) => getClientKey(request, options.keyPrefix),
    skip: (request: Request) =>
      env.NODE_ENV === "test" &&
      !options.enforceInTest &&
      request.headers["x-test-ratelimit"] !== "1",
    handler: (_request, response) => {
      response.setHeader("Retry-After", retryAfterSeconds);
      response.status(429).json({
        error: {
          code: "rate_limited",
          message: "Too many requests. Please wait before trying again.",
        },
      });
    },
  });
}

export const apiRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 300,
  keyPrefix: "api",
});

export const loginRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 10,
  keyPrefix: "login",
});

export const passwordResetRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 5,
  keyPrefix: "pwd_reset",
});

export const inviteRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 15,
  keyPrefix: "invite",
});

export const adminMutationRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 60,
  keyPrefix: "admin",
});

export const testMessageRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 5,
  keyPrefix: "wa_test_msg",
});

export const webhookRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 600,
  keyPrefix: "webhook",
});
