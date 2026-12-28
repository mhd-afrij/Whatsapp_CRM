import type { NextFunction, Request, Response } from "express";

import { env } from "../config/env";

interface RateLimitOptions {
  windowMs: number;
  max: number;
  keyPrefix: string;
  enforceInTest?: boolean;
}

const buckets = new Map<string, number[]>();

export function resetRateLimits(): void {
  buckets.clear();
}

export function createRateLimiter(options: RateLimitOptions) {
  return (request: Request, response: Response, next: NextFunction): void => {
    if (env.NODE_ENV === "test" && !options.enforceInTest && request.headers["x-test-ratelimit"] !== "1") {
      next();
      return;
    }

    const now = Date.now();
    const ip = request.ip || request.socket.remoteAddress || "unknown";
    const key = `${options.keyPrefix}:${ip}`;
    const cutoff = now - options.windowMs;
    const recent = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);

    if (recent.length >= options.max) {
      response.status(429).json({
        error: {
          code: "rate_limited",
          message: "Too many requests. Please wait before trying again.",
        },
      });
      return;
    }

    recent.push(now);
    buckets.set(key, recent);
    next();
  };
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

export const inviteRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 15,
  keyPrefix: "invite",
});

export const testMessageRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 5,
  keyPrefix: "wa_test_msg",
});
