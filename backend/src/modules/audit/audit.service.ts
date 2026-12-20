import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DiscoveryService, Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { RequestMethod } from '@nestjs/common';
import { Repository } from 'typeorm';
import { Booking } from '../../database/entities/booking.entity';
import { Call } from '../../database/entities/call.entity';
import { Payment } from '../../database/entities/payment.entity';
import { Restaurant } from '../../database/entities/restaurant.entity';
import { Review } from '../../database/entities/review.entity';
import { Walkin } from '../../database/entities/walkin.entity';
import { WorkerLog } from '../../database/entities/worker-log.entity';

export interface OrphanCheck {
  count: number;
  /** Sample ids only (max 10) — never phone numbers or secrets. */
  sampleIds: string[];
}

export interface DataHealthReport {
  checkedAt: string;
  checks: {
    paymentsWithoutBooking: OrphanCheck;
    bookingsWithoutRestaurant: OrphanCheck;
    reviewsWithoutRestaurant: OrphanCheck;
    callsWithoutRestaurant: OrphanCheck;
    walkinsWithoutRestaurant: OrphanCheck;
  };
}

export interface RouteReport {
  method: string;
  path: string;
  guarded: boolean;
  guards: string[];
}

export interface SecurityReport {
  generatedAt: string;
  routeCount: number;
  guardedCount: number;
  routes: RouteReport[];
  /** Routes with no auth guard that are not on the known-public list. */
  missingGuard: RouteReport[];
  rateLimiting: {
    global: string;
    otpSend: string;
    otpVerify: string;
    bookingCreate: string;
  };
  jwt: {
    accessExpiresIn: string;
    refreshExpiresIn: string;
    note: string;
  };
}

/** Public routes by design — everything else must carry an auth guard. */
export const KNOWN_PUBLIC_ROUTES: { method: string; path: string }[] = [
  { method: 'GET', path: '/api/v1/health' },
  { method: 'GET', path: '/api/v1/health/ready' },
  { method: 'POST', path: '/api/v1/auth/send-otp' },
  { method: 'POST', path: '/api/v1/auth/verify-otp' },
  // PIN login (Item 4, Dec 5 2026) — public by design, same as OTP was.
  { method: 'POST', path: '/api/v1/auth/register' },
  { method: 'POST', path: '/api/v1/auth/login' },
  { method: 'POST', path: '/api/v1/auth/refresh' },
  { method: 'POST', path: '/api/v1/auth/admin/login' },
  { method: 'GET', path: '/api/v1/restaurants' },
  { method: 'GET', path: '/api/v1/restaurants/:id' },
  { method: 'GET', path: '/api/v1/restaurants/:id/menu' },
  { method: 'GET', path: '/api/v1/bookings/availability' },
];

function joinPaths(...parts: string[]): string {
  const joined = parts
    .map((p) => p.replace(/^\/+|\/+$/g, ''))
    .filter((p) => p.length > 0)
    .join('/');
  return `/api/v1/${joined}`;
}

/**
 * Audit — blueprint §14 Phase 4 (security + data check). READ-ONLY: these
 * endpoints report problems, they never change guards, data, or config.
 */
@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(Payment)
    private readonly payments: Repository<Payment>,
    @InjectRepository(Booking)
    private readonly bookings: Repository<Booking>,
    @InjectRepository(Review)
    private readonly reviews: Repository<Review>,
    @InjectRepository(Call)
    private readonly calls: Repository<Call>,
    @InjectRepository(Walkin)
    private readonly walkins: Repository<Walkin>,
    @InjectRepository(Restaurant)
    private readonly restaurants: Repository<Restaurant>,
    @InjectRepository(WorkerLog)
    private readonly workerLogs: Repository<WorkerLog>,
    private readonly discovery: DiscoveryService,
    private readonly reflector: Reflector,
    private readonly config: ConfigService,
  ) {}

  /** Orphan-data checks: counts + sample ids (max 10 per check). */
  async dataHealth(): Promise<DataHealthReport> {
    const [payments, bookings, reviews, calls, walkins, restaurants] = await Promise.all([
      this.payments.find(),
      this.bookings.find(),
      this.reviews.find(),
      this.calls.find(),
      this.walkins.find(),
      this.restaurants.find(),
    ]);
    const restaurantIds = new Set(restaurants.map((r) => r.id));
    const bookingIds = new Set(bookings.map((b) => b.id));
    const check = (rows: { id: string }[]): OrphanCheck => ({
      count: rows.length,
      sampleIds: rows.slice(0, 10).map((r) => r.id),
    });
    return {
      checkedAt: new Date().toISOString(),
      checks: {
        paymentsWithoutBooking: check(
          // Hotel payments (Phase 5) have no booking_id — only a payment
          // that names a restaurant booking can be orphaned this way.
          payments.filter((p) => p.bookingId && !bookingIds.has(p.bookingId)),
        ),
        bookingsWithoutRestaurant: check(
          bookings.filter((b) => !restaurantIds.has(b.restaurantId)),
        ),
        reviewsWithoutRestaurant: check(
          // Hotel reviews (Phase 5) have a hotel_id instead of a
          // restaurant_id and are not restaurant orphans.
          reviews.filter(
            (r) => !r.hotelId && (!r.restaurantId || !restaurantIds.has(r.restaurantId)),
          ),
        ),
        callsWithoutRestaurant: check(calls.filter((c) => !restaurantIds.has(c.restaurantId))),
        walkinsWithoutRestaurant: check(walkins.filter((w) => !restaurantIds.has(w.restaurantId))),
      },
    };
  }

  /** Self-check report: every registered route and whether it has an auth guard. */
  security(): SecurityReport {
    const routes: RouteReport[] = [];
    for (const wrapper of this.discovery.getControllers()) {
      const instance = wrapper.instance as Record<string, unknown> | undefined;
      if (!instance || !wrapper.metatype) continue;
      const ctrlPath = this.reflector.get<string>(PATH_METADATA, wrapper.metatype) ?? '';
      for (const name of Object.getOwnPropertyNames(Object.getPrototypeOf(instance))) {
        const handler = instance[name] as (...args: never[]) => unknown;
        if (typeof handler !== 'function') continue;
        const method = this.reflector.get<number>(METHOD_METADATA, handler);
        if (method === undefined) continue;
        const methodPath = this.reflector.get<string>(PATH_METADATA, handler) ?? '';
        const guards =
          this.reflector.getAllAndOverride<unknown[]>(GUARDS_METADATA, [
            handler,
            wrapper.metatype,
          ]) ?? [];
        const guardNames = guards.map((g) => (typeof g === 'function' ? g.name : String(g)));
        routes.push({
          method: RequestMethod[method] ?? String(method),
          path: joinPaths(ctrlPath, methodPath),
          guarded: guardNames.length > 0,
          guards: guardNames,
        });
      }
    }
    routes.sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
    const missingGuard = routes.filter(
      (r) =>
        !r.guarded && !KNOWN_PUBLIC_ROUTES.some((p) => p.method === r.method && p.path === r.path),
    );
    return {
      generatedAt: new Date().toISOString(),
      routeCount: routes.length,
      guardedCount: routes.filter((r) => r.guarded).length,
      routes,
      missingGuard,
      rateLimiting: {
        global: 'RateLimitMiddleware: 60 requests/min per IP + route (all routes)',
        otpSend: 'OtpRateLimitMiddleware: 5 sends per phone per 10 min on POST /auth/send-otp',
        otpVerify:
          'OtpService: 5 wrong attempts then a 30-minute lock (OTP_MAX_ATTEMPTS=5, OTP_LOCK_MS=30min)',
        bookingCreate: `BookingCreateRateLimitGuard: ${this.config.get<number>('app.bookingCreatePerUserPerHour') ?? 10} creates per user per hour (BOOKING_CREATE_PER_USER_PER_HOUR, default 10)`,
      },
      jwt: {
        accessExpiresIn: this.config.get<string>('app.jwtExpiresIn') ?? '15m',
        refreshExpiresIn: this.config.get<string>('app.jwtRefreshExpiresIn') ?? '7d',
        note: 'No credential values are included in this report.',
      },
    };
  }

  /** Most recent worker log rows (blueprint §20.1 — super admin sees what the worker did). */
  async listWorkerLogs(limit = 50): Promise<WorkerLog[]> {
    const take = Math.min(Math.max(limit, 1), 100);
    return this.workerLogs.find({ order: { createdAt: 'DESC' }, take });
  }
}
