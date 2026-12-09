import type { NextFunction, Request, Response } from "express";

export function apiRateLimiter(
  _request: Request,
  _response: Response,
  next: NextFunction,
): void {
  next();
}
