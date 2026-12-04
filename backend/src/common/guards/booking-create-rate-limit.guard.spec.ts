import { HttpStatus } from '@nestjs/common';
import { BookingCreateRateLimitGuard } from './booking-create-rate-limit.guard';

function contextFor(userId: string): Parameters<BookingCreateRateLimitGuard['canActivate']>[0] {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ user: { sub: userId }, ip: '127.0.0.1' }),
    }),
  } as never;
}

describe('BookingCreateRateLimitGuard', () => {
  it('allows creates up to the hourly limit, then returns 429', () => {
    const guard = new BookingCreateRateLimitGuard();
    guard.limitPerHour = 3;
    const ctx = contextFor('u-1');
    expect(guard.canActivate(ctx)).toBe(true);
    expect(guard.canActivate(ctx)).toBe(true);
    expect(guard.canActivate(ctx)).toBe(true);
    expect(() => guard.canActivate(ctx)).toThrow(
      expect.objectContaining({ status: HttpStatus.TOO_MANY_REQUESTS }),
    );
    expect(guard.hitsFor('u-1')).toBe(4);
  });

  it('limits per user, not per IP — another user is unaffected', () => {
    const guard = new BookingCreateRateLimitGuard();
    guard.limitPerHour = 1;
    expect(guard.canActivate(contextFor('u-1'))).toBe(true);
    expect(() => guard.canActivate(contextFor('u-1'))).toThrow();
    expect(guard.canActivate(contextFor('u-2'))).toBe(true);
  });
});
