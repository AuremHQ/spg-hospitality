import { CallHandler, ExecutionContext } from '@nestjs/common';
import { firstValueFrom, of } from 'rxjs';
import { TransformInterceptor } from './transform.interceptor';

function contextFor(url: string): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ url }) }),
  } as unknown as ExecutionContext;
}

function handlerReturning<T>(value: T): CallHandler<T> {
  return { handle: () => of(value) };
}

describe('TransformInterceptor', () => {
  const interceptor = new TransformInterceptor();

  it('wraps normal API answers as { success: true, data }', async () => {
    const result = await firstValueFrom(
      interceptor.intercept(contextFor('/api/v1/restaurants'), handlerReturning({ id: 'r1' })),
    );
    expect(result).toEqual({ success: true, data: { id: 'r1' } });
  });

  it('leaves health probes unwrapped so the deploy gate sees top-level ok', async () => {
    const health = { ok: true, status: 'ok', checks: { database: 'ok', redis: 'ok' } };
    const result = await firstValueFrom(
      interceptor.intercept(contextFor('/api/v1/health/ready'), handlerReturning(health)),
    );
    expect(result).toEqual(health);
  });
});
