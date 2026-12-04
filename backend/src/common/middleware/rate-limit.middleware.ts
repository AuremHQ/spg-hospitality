import { HttpException, HttpStatus, Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';

export interface RateLimitWindow {
  count: number;
  resetAt: number;
}

/**
 * Fixed-window in-memory rate limiter (stops OTP spam, blueprint §18).
 * Keyed per IP + route. For multi-instance prod this moves to Redis —
 * the interface stays the same.
 */
@Injectable()
export class RateLimitMiddleware implements NestMiddleware {
  private readonly windows = new Map<string, RateLimitWindow>();
  private readonly limit: number;
  private readonly windowMs: number;

  constructor(limit = 60, windowMs = 60_000) {
    this.limit = limit;
    this.windowMs = windowMs;
  }

  use(req: Request, _res: Response, next: NextFunction): void {
    const key = `${req.ip ?? 'unknown'}:${req.method}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    const existing = this.windows.get(key);
    if (!existing || now >= existing.resetAt) {
      this.windows.set(key, { count: 1, resetAt: now + this.windowMs });
      next();
      return;
    }
    existing.count += 1;
    if (existing.count > this.limit) {
      throw new HttpException(
        'Too many requests. Please wait a minute and try again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    next();
  }

  /** Test helper: how many hits this key has in the current window. */
  hitsFor(key: string): number {
    return this.windows.get(key)?.count ?? 0;
  }
}

/** Stricter limiter for OTP endpoints: 5 sends per phone per 10 minutes. */
@Injectable()
export class OtpRateLimitMiddleware implements NestMiddleware {
  private readonly windows = new Map<string, RateLimitWindow>();
  private readonly limit = 5;
  private readonly windowMs = 10 * 60 * 1000;

  use(req: Request, _res: Response, next: NextFunction): void {
    const body = req.body as { phone?: string } | undefined;
    const key = `otp:${req.ip ?? 'unknown'}:${body?.phone ?? 'unknown'}`;
    const now = Date.now();
    const existing = this.windows.get(key);
    if (!existing || now >= existing.resetAt) {
      this.windows.set(key, { count: 1, resetAt: now + this.windowMs });
      next();
      return;
    }
    existing.count += 1;
    if (existing.count > this.limit) {
      throw new HttpException(
        'Too many OTP requests. Please wait 10 minutes and try again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    next();
  }
}
