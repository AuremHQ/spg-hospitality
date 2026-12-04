import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { randomUUID } from 'crypto';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      requestId?: string;
    }
  }
}

/** Query params whose values must never appear in a log line. */
const SENSITIVE_QUERY_PARAMS = new Set(['otp', 'code', 'token', 'password', 'phone']);

/** Redact sensitive query-param values from a URL (e.g. ?otp=123456). */
export function redactUrl(url: string): string {
  const q = url.indexOf('?');
  if (q === -1) return url;
  const base = url.slice(0, q);
  const params = new URLSearchParams(url.slice(q + 1));
  for (const key of [...params.keys()]) {
    if (SENSITIVE_QUERY_PARAMS.has(key.toLowerCase())) params.set(key, '[redacted]');
  }
  const redacted = params.toString();
  return redacted ? `${base}?${redacted}` : base;
}

export interface RequestLogLine {
  requestId: string;
  method: string;
  url: string;
  status: number;
  ms: number;
}

/**
 * Build the request log line. Only these five fields are ever logged —
 * the interceptor never reads the request body or auth headers, so no
 * OTP, token, password, or phone number can reach the log. Sensitive
 * query-param values are redacted.
 */
export function buildRequestLogLine(input: RequestLogLine): string {
  return JSON.stringify({
    requestId: input.requestId,
    method: input.method,
    url: redactUrl(input.url),
    status: input.status,
    ms: input.ms,
  });
}

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger(LoggingInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<{
      method: string;
      url: string;
      headers: Record<string, string | undefined>;
      requestId?: string;
    }>();
    const requestId = request.headers['x-request-id'] ?? randomUUID();
    request.requestId = requestId;
    const started = Date.now();
    return next.handle().pipe(
      tap(() => {
        const response = http.getResponse<{ statusCode: number }>();
        this.logger.log(
          buildRequestLogLine({
            requestId,
            method: request.method,
            url: request.url,
            status: response.statusCode,
            ms: Date.now() - started,
          }),
        );
      }),
    );
  }
}
