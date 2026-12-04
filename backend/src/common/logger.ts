import pino, { Logger as PinoLogger } from 'pino';

/** Structured pino logger (blueprint §18 + plan §2 standard 5). */
export function createLogger(name = 'spg'): PinoLogger {
  const pretty = process.env.NODE_ENV !== 'production';
  return pino({
    name,
    level: process.env.LOG_LEVEL ?? 'info',
    transport: pretty
      ? { target: 'pino-pretty', options: { colorize: true, singleLine: true } }
      : undefined,
  });
}

export const logger = createLogger();

import type { LoggerService } from '@nestjs/common';

/** Nest-compatible logger backed by pino (structured JSON in prod). */
export class PinoLoggerService implements LoggerService {
  private readonly pinoLogger: PinoLogger;

  constructor(name = 'spg') {
    this.pinoLogger = createLogger(name);
  }

  log(message: unknown, ...args: unknown[]): void {
    this.pinoLogger.info({ args }, String(message));
  }

  error(message: unknown, ...args: unknown[]): void {
    this.pinoLogger.error({ args }, String(message));
  }

  warn(message: unknown, ...args: unknown[]): void {
    this.pinoLogger.warn({ args }, String(message));
  }

  debug(message: unknown, ...args: unknown[]): void {
    this.pinoLogger.debug({ args }, String(message));
  }

  verbose(message: unknown, ...args: unknown[]): void {
    this.pinoLogger.trace({ args }, String(message));
  }

  fatal(message: unknown, ...args: unknown[]): void {
    this.pinoLogger.fatal({ args }, String(message));
  }
}
