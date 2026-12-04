import { Logger } from '@nestjs/common';
import { of } from 'rxjs';
import {
  LoggingInterceptor,
  buildRequestLogLine,
  redactUrl,
} from './logging.interceptor';

describe('redactUrl', () => {
  it('redacts sensitive query-param values and keeps the rest', () => {
    expect(redactUrl('/auth/verify-otp?otp=123456&phone=9876543210')).toBe(
      '/auth/verify-otp?otp=%5Bredacted%5D&phone=%5Bredacted%5D',
    );
    expect(redactUrl('/restaurants?page=2')).toBe('/restaurants?page=2');
    expect(redactUrl('/health')).toBe('/health');
  });
});

describe('buildRequestLogLine', () => {
  it('logs only the five whitelisted fields', () => {
    const line = buildRequestLogLine({
      requestId: 'req-1',
      method: 'POST',
      url: '/auth/verify-otp?otp=123456',
      status: 200,
      ms: 12,
    });
    const parsed = JSON.parse(line) as Record<string, unknown>;
    expect(Object.keys(parsed).sort()).toEqual([
      'method',
      'ms',
      'requestId',
      'status',
      'url',
    ]);
    expect(parsed.url).toBe('/auth/verify-otp?otp=%5Bredacted%5D');
  });
});

describe('LoggingInterceptor (log hygiene)', () => {
  it('never writes an OTP, token, password, or phone number to the log', (done) => {
    const seen: string[] = [];
    const spy = jest.spyOn(Logger.prototype, 'log').mockImplementation((message: unknown) => {
      seen.push(String(message));
    });
    const interceptor = new LoggingInterceptor();
    // A request carrying secrets in body, headers, and query string.
    const request = {
      method: 'POST',
      url: '/auth/verify-otp?otp=123456&phone=919876543210',
      headers: { authorization: 'Bearer secret-jwt-token' },
      body: { phone: '919876543210', code: '123456', password: 'hunter2' },
    };
    const context = {
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => ({ statusCode: 200 }),
      }),
    } as never;
    interceptor.intercept(context, { handle: () => of({}) }).subscribe({
      complete: () => {
        try {
          expect(seen).toHaveLength(1);
          const line = seen[0];
          expect(line).not.toContain('123456');
          expect(line).not.toContain('919876543210');
          expect(line).not.toContain('9876543210');
          expect(line).not.toContain('secret-jwt-token');
          expect(line).not.toContain('hunter2');
          expect(line).not.toContain('Bearer');
          expect(line).toContain('/auth/verify-otp');
          done();
        } catch (error) {
          done(error as Error);
        } finally {
          spy.mockRestore();
        }
      },
    });
  });
});
