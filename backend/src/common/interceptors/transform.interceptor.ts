import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export interface ApiResponse<T> {
  success: true;
  data: T;
}

/**
 * Every success answer follows { success: true, data } (blueprint §18) —
 * EXCEPT the health probes. Aurem Deploy's health gate polls
 * /api/v1/health/ready and requires a top-level `ok: true` in the JSON
 * body; wrapping it as { success, data: { ok } } made every deploy fail
 * the gate while the app was healthy (proven live Dec 20, 2026).
 */
@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<T, ApiResponse<T> | T> {
  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<ApiResponse<T> | T> {
    const request = context.switchToHttp().getRequest<{ url?: string }>();
    if (request?.url?.includes('/health')) {
      return next.handle();
    }
    return next.handle().pipe(map((data) => ({ success: true as const, data })));
  }
}
