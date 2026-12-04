import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';

export const BOOKING_CREATE_WINDOW_MS = 60 * 60 * 1000;
export const DEFAULT_BOOKING_CREATE_PER_USER_PER_HOUR = 10;

/**
 * Per-user hourly limit on booking creation (blueprint §18 rate limiting).
 * Runs after JwtAuthGuard, so req.user is set and the limit keys on the
 * user id (not the IP — one shared IP must not block a whole household).
 * In-memory fixed window; multi-instance prod moves this to Redis.
 * Limit is env-configurable via BOOKING_CREATE_PER_USER_PER_HOUR.
 * No constructor params: Nest instantiates @UseGuards classes with
 * `new Guard()`, so the limit is read here as a field initializer.
 */
@Injectable()
export class BookingCreateRateLimitGuard implements CanActivate {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();

  /** Env-overridable limit; tests may assign a smaller value directly. */
  limitPerHour: number =
    parseInt(process.env.BOOKING_CREATE_PER_USER_PER_HOUR ?? '', 10) ||
    DEFAULT_BOOKING_CREATE_PER_USER_PER_HOUR;

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      user?: { sub?: string };
      ip?: string;
    }>();
    const key = request.user?.sub ?? request.ip ?? 'unknown';
    const now = Date.now();
    const existing = this.windows.get(key);
    if (!existing || now >= existing.resetAt) {
      this.windows.set(key, { count: 1, resetAt: now + BOOKING_CREATE_WINDOW_MS });
      return true;
    }
    existing.count += 1;
    if (existing.count > this.limitPerHour) {
      throw new HttpException(
        'Too many bookings created. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }

  /** Test helper: how many creates this user has in the current window. */
  hitsFor(key: string): number {
    return this.windows.get(key)?.count ?? 0;
  }
}
