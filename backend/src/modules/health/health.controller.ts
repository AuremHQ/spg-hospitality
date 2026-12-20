import { Controller, Get, Inject, Res } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { Response } from 'express';
import Redis from 'ioredis';
import { DataSource } from 'typeorm';
import { REDIS_CLIENT } from '../auth/tokens';

export interface HealthStatus {
  /** `true` when the service is ready — Aurem Deploy's health gate needs this field. */
  ok: boolean;
  status: 'ok' | 'degraded';
  uptimeSeconds: number;
  checks: { database: string; redis: string };
}

@Controller('health')
export class HealthController {
  private readonly startedAt = Date.now();

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(REDIS_CLIENT) private readonly redis: Redis | null,
  ) {}

  /**
   * Liveness probe — 200 while the process is up. Reports dependency state
   * in the body but never fails on it; use /health/ready for gating.
   */
  @Get()
  async health(): Promise<HealthStatus> {
    return this.check();
  }

  /**
   * Readiness gate — 200 ONLY when every dependency the backend needs is
   * up (Postgres AND Redis). Anything else is 503 with the same body, so a
   * load balancer / deploy gate can trust the status code, not just the
   * body's `status` field. Redis is required here: OTP, refresh-token
   * revocation and the BullMQ worker all use it, so the API is not fully
   * ready without it.
   */
  @Get('ready')
  async ready(@Res({ passthrough: true }) res?: Response): Promise<HealthStatus> {
    const result = await this.check();
    const isReady = result.checks.database === 'ok' && result.checks.redis === 'ok';
    if (!isReady) {
      result.status = 'degraded';
      result.ok = false;
      res?.status(503);
    }
    return result;
  }

  private async check(): Promise<HealthStatus> {
    let database = 'ok';
    try {
      await this.dataSource.query('SELECT 1');
    } catch {
      database = 'error';
    }
    let redis = 'ok';
    if (this.redis === null) {
      redis = 'not-configured';
    } else {
      try {
        await this.redis.ping();
      } catch {
        redis = 'error';
      }
    }
    const status = database === 'ok' && redis !== 'error' ? 'ok' : 'degraded';
    return {
      ok: status === 'ok',
      status,
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      checks: { database, redis },
    };
  }
}
