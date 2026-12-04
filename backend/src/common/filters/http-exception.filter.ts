import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

export interface ApiErrorBody {
  success: false;
  error: { code: string; message: string };
}

/**
 * Clean errors, no stack traces to the client (blueprint §18).
 * The requestId lets support trace a failure in the logs.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request & { requestId?: string }>();
    const requestId = request.requestId ?? 'unknown';

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let message = 'Something went wrong. Please try again.';
    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (typeof body === 'object' && body !== null && 'message' in body) {
        const raw = (body as { message: unknown }).message;
        message = Array.isArray(raw) ? raw.join('; ') : String(raw);
      }
      code = status >= 500 ? 'INTERNAL_ERROR' : `HTTP_${status}`;
    }
    this.logger.error(
      JSON.stringify({
        requestId,
        method: request.method,
        url: request.url,
        status,
        code,
        message,
      }),
    );
    response
      .status(status)
      .json({ success: false, error: { code, message } } satisfies ApiErrorBody);
  }
}
