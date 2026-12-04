import { HttpException, HttpStatus } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { OtpRateLimitMiddleware, RateLimitMiddleware } from './rate-limit.middleware';

function req(ip: string, method: string, path: string, body?: unknown): Request {
  return { ip, method, baseUrl: '', path, body } as unknown as Request;
}

describe('RateLimitMiddleware', () => {
  it('allows requests under the limit and blocks over it', () => {
    const middleware = new RateLimitMiddleware(3, 60_000);
    const next: NextFunction = jest.fn();
    const res = {} as Response;
    for (let i = 0; i < 3; i++) {
      middleware.use(req('1.2.3.4', 'GET', '/health'), res, next);
    }
    expect(next).toHaveBeenCalledTimes(3);
    expect(() => middleware.use(req('1.2.3.4', 'GET', '/health'), res, next)).toThrow(
      HttpException,
    );
    try {
      middleware.use(req('1.2.3.4', 'GET', '/health'), res, next);
    } catch (error) {
      expect((error as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    }
  });

  it('limits per IP — a different IP is unaffected', () => {
    const middleware = new RateLimitMiddleware(1, 60_000);
    const next: NextFunction = jest.fn();
    const res = {} as Response;
    middleware.use(req('1.1.1.1', 'GET', '/health'), res, next);
    expect(() => middleware.use(req('1.1.1.1', 'GET', '/health'), res, next)).toThrow(
      HttpException,
    );
    middleware.use(req('2.2.2.2', 'GET', '/health'), res, next);
    expect(next).toHaveBeenCalledTimes(2);
  });
});

describe('OtpRateLimitMiddleware', () => {
  it('blocks a 6th OTP send for the same phone within 10 minutes', () => {
    const middleware = new OtpRateLimitMiddleware();
    const next: NextFunction = jest.fn();
    const res = {} as Response;
    for (let i = 0; i < 5; i++) {
      middleware.use(
        req('1.2.3.4', 'POST', '/auth/send-otp', { phone: '+919876543210' }),
        res,
        next,
      );
    }
    expect(() =>
      middleware.use(
        req('1.2.3.4', 'POST', '/auth/send-otp', { phone: '+919876543210' }),
        res,
        next,
      ),
    ).toThrow(HttpException);
  });
});
