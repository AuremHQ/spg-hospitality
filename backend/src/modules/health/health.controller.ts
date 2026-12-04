import { Controller, Get, Inject } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import Redis from 'ioredis';
import { DataSource } from 'typeorm';
import { REDIS_CLIENT } from '../auth/tokens';

export interface HealthStatus {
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

  @Get()
  async health(): Promise<HealthStatus> {
    return this.check();
  }

  @Get('ready')
  async ready(): Promise<HealthStatus> {
    return this.check();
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
      status,
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      checks: { database, redis },
    };
  }
}
