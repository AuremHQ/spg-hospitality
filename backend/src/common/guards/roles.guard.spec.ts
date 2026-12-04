import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';

function contextWith(user: Record<string, unknown> | undefined): ExecutionContext {
  const ctx = {
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as unknown as ExecutionContext;
  return ctx;
}

describe('RolesGuard', () => {
  it('allows the endpoint when no roles are required', () => {
    const reflector = {
      getAllAndOverride: (): undefined => undefined,
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);
    const ctx = {
      switchToHttp: () => ({ getRequest: () => ({}) }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as unknown as ExecutionContext;
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('allows a super admin on a super-admin endpoint', () => {
    const reflector = {
      getAllAndOverride: (): string[] => ['super_admin'],
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);
    const ctx = contextWith({ role: 'super_admin' });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('rejects a customer on a super-admin endpoint (403)', () => {
    const reflector = {
      getAllAndOverride: (): string[] => ['super_admin'],
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);
    const ctx = contextWith({ role: 'customer' });
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('rejects a request with no signed-in user', () => {
    const reflector = {
      getAllAndOverride: (): string[] => ['super_admin'],
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);
    const ctx = contextWith(undefined);
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});
