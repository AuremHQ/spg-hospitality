import { Controller, Get, UseGuards } from '@nestjs/common';
import { DiscoveryModule, DiscoveryService, Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AuditService, KNOWN_PUBLIC_ROUTES } from './audit.service';
import { AuditController } from './audit.controller';
import { AuthController } from '../auth/auth.controller';
import { AuthService } from '../auth/auth.service';
import { REDIS_CLIENT } from '../auth/tokens';
import { BookingsController } from '../bookings/bookings.controller';
import { BookingsService } from '../bookings/bookings.service';
import { CallsController } from '../calls/calls.controller';
import { CallsService } from '../calls/calls.service';
import { HealthController } from '../health/health.controller';

function mockRepo(rows: unknown[] = []): { find: jest.Mock } {
  return { find: jest.fn().mockResolvedValue(rows) };
}

class FakeGuard {
  canActivate(): boolean {
    return true;
  }
}

@Controller('fake')
@UseGuards(FakeGuard)
class FakeGuardedController {
  @Get('guarded')
  guarded(): string {
    return 'ok';
  }
}

@Controller('open')
class FakeOpenController {
  @Get('public')
  open(): string {
    return 'ok';
  }
}

function buildService(overrides: {
  payments?: unknown[];
  bookings?: unknown[];
  reviews?: unknown[];
  calls?: unknown[];
  walkins?: unknown[];
  restaurants?: unknown[];
  controllers?: unknown[];
} = {}): AuditService {
  const discovery = {
    getControllers: jest.fn().mockReturnValue(
      (overrides.controllers ?? []).map((instance) => ({
        instance,
        metatype: (instance as object).constructor,
      })),
    ),
  } as never;
  const config = {
    get: jest.fn((key: string) => {
      if (key === 'app.jwtExpiresIn') return '15m';
      if (key === 'app.jwtRefreshExpiresIn') return '7d';
      if (key === 'app.bookingCreatePerUserPerHour') return 10;
      return undefined;
    }),
  } as never;
  return new AuditService(
    mockRepo(overrides.payments) as never,
    mockRepo(overrides.bookings) as never,
    mockRepo(overrides.reviews) as never,
    mockRepo(overrides.calls) as never,
    mockRepo(overrides.walkins) as never,
    mockRepo(overrides.restaurants) as never,
    mockRepo() as never,
    discovery as never,
    new Reflector(),
    config as never,
  );
}

describe('AuditService', () => {
  describe('dataHealth', () => {
    it('counts orphans and caps sample ids at 10', async () => {
      const payments = Array.from({ length: 12 }, (_, i) => ({
        id: `p-${i}`,
        bookingId: 'b-missing',
      }));
      const service = buildService({
        payments,
        bookings: [{ id: 'b-1', restaurantId: 'r-1' }],
        restaurants: [{ id: 'r-1' }],
      });

      const report = await service.dataHealth();

      expect(report.checks.paymentsWithoutBooking.count).toBe(12);
      expect(report.checks.paymentsWithoutBooking.sampleIds).toHaveLength(10);
      expect(report.checks.bookingsWithoutRestaurant.count).toBe(0);
      expect(report.checks.reviewsWithoutRestaurant.count).toBe(0);
      expect(report.checks.callsWithoutRestaurant.count).toBe(0);
      expect(report.checks.walkinsWithoutRestaurant.count).toBe(0);
    });

    it('flags bookings, reviews, calls and walk-ins whose restaurant does not exist', async () => {
      const service = buildService({
        bookings: [{ id: 'b-9', restaurantId: 'r-gone' }],
        reviews: [
          { id: 'rev-1', restaurantId: 'r-gone' },
          { id: 'rev-2', restaurantId: undefined },
        ],
        calls: [{ id: 'c-9', restaurantId: 'r-gone' }],
        walkins: [{ id: 'w-9', restaurantId: 'r-gone' }],
        restaurants: [{ id: 'r-1' }],
      });

      const report = await service.dataHealth();

      expect(report.checks.bookingsWithoutRestaurant.sampleIds).toEqual(['b-9']);
      expect(report.checks.reviewsWithoutRestaurant.sampleIds).toEqual(['rev-1', 'rev-2']);
      expect(report.checks.callsWithoutRestaurant.sampleIds).toEqual(['c-9']);
      expect(report.checks.walkinsWithoutRestaurant.sampleIds).toEqual(['w-9']);
    });
  });

  describe('security', () => {
    it('lists every route with its guards and flags an unguarded non-public route', () => {
      const service = buildService({
        controllers: [new FakeGuardedController(), new FakeOpenController()],
      });

      const report = service.security();

      expect(report.routeCount).toBe(2);
      expect(report.guardedCount).toBe(1);
      const guarded = report.routes.find((r) => r.path === '/api/v1/fake/guarded');
      expect(guarded?.guarded).toBe(true);
      expect(guarded?.guards).toContain('FakeGuard');
      expect(report.missingGuard.map((r) => r.path)).toEqual(['/api/v1/open/public']);
    });

    it('does not flag the known public routes', () => {
      const service = buildService({ controllers: [] });
      const report = service.security();
      // With no controllers there is nothing to flag; the allow-list itself
      // is the contract — every entry must be a real public route.
      expect(report.missingGuard).toEqual([]);
      expect(KNOWN_PUBLIC_ROUTES).toContainEqual({
        method: 'GET',
        path: '/api/v1/bookings/availability',
      });
      expect(KNOWN_PUBLIC_ROUTES).toContainEqual({
        method: 'POST',
        path: '/api/v1/auth/send-otp',
      });
      // PIN login (Item 4, Dec 5 2026) — public by design, same as OTP was.
      expect(KNOWN_PUBLIC_ROUTES).toContainEqual({
        method: 'POST',
        path: '/api/v1/auth/register',
      });
      expect(KNOWN_PUBLIC_ROUTES).toContainEqual({
        method: 'POST',
        path: '/api/v1/auth/login',
      });
    });

    it('reports rate limits and JWT expiry without any secret', () => {
      const service = buildService({ controllers: [] });
      const report = service.security();
      expect(report.jwt.accessExpiresIn).toBe('15m');
      expect(report.jwt.refreshExpiresIn).toBe('7d');
      expect(report.rateLimiting.otpVerify).toContain('30-minute lock');
      expect(report.rateLimiting.bookingCreate).toContain('10 creates per user per hour');
      expect(JSON.stringify(report)).not.toMatch(/secret|password/i);
    });
  });

  describe('security (real controllers)', () => {
    it('reads guard metadata off the real route table and finds no unguarded surprise', async () => {
      const moduleRef = await Test.createTestingModule({
        imports: [DiscoveryModule],
        controllers: [
          HealthController,
          AuthController,
          BookingsController,
          CallsController,
          AuditController,
        ],
        providers: [
          { provide: DataSource, useValue: {} },
          { provide: REDIS_CLIENT, useValue: null },
          { provide: AuthService, useValue: {} },
          { provide: BookingsService, useValue: {} },
          { provide: CallsService, useValue: {} },
          { provide: AuditService, useValue: {} },
          Reflector,
        ],
      }).compile();
      const discovery = moduleRef.get(DiscoveryService);
      const reflector = moduleRef.get(Reflector);
      const service = new AuditService(
        mockRepo() as never,
        mockRepo() as never,
        mockRepo() as never,
        mockRepo() as never,
        mockRepo() as never,
        mockRepo() as never,
        mockRepo() as never,
        discovery,
        reflector,
        {
          get: jest.fn((key: string) => {
            if (key === 'app.jwtExpiresIn') return '15m';
            if (key === 'app.jwtRefreshExpiresIn') return '7d';
            if (key === 'app.bookingCreatePerUserPerHour') return 10;
            return undefined;
          }),
        } as never,
      );

      const report = service.security();

      // Every unguarded route in the real table is a known-public one.
      expect(report.missingGuard).toEqual([]);
      const byPath = (method: string, path: string) =>
        report.routes.find((r) => r.method === method && r.path === path);
      expect(byPath('GET', '/api/v1/health')?.guarded).toBe(false);
      expect(byPath('POST', '/api/v1/auth/send-otp')?.guarded).toBe(false);
      expect(byPath('POST', '/api/v1/auth/logout')?.guarded).toBe(true);
      expect(byPath('POST', '/api/v1/auth/logout')?.guards).toContain('JwtAuthGuard');
      expect(byPath('POST', '/api/v1/bookings')?.guarded).toBe(true);
      expect(byPath('POST', '/api/v1/bookings')?.guards).toContain(
        'BookingCreateRateLimitGuard',
      );
      expect(byPath('GET', '/api/v1/bookings/availability')?.guarded).toBe(false);
      expect(byPath('GET', '/api/v1/restaurants/:id/calls')?.guarded).toBe(true);
      expect(byPath('GET', '/api/v1/admin/audit/security')?.guarded).toBe(true);
      expect(report.routeCount).toBeGreaterThan(15);
    });
  });
});
