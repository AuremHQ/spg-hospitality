import { Test, TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { HealthController } from './health.controller';
import { REDIS_CLIENT } from '../auth/tokens';

describe('HealthController', () => {
  let controller: HealthController;
  const query = jest.fn().mockResolvedValue([{ '?column?': 1 }]);

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: DataSource, useValue: { query } },
        { provide: REDIS_CLIENT, useValue: null },
      ],
    }).compile();
    controller = module.get<HealthController>(HealthController);
  });

  it('/health returns ok with database + redis checks', async () => {
    const result = await controller.health();
    expect(result.ok).toBe(true);
    expect(result.status).toBe('ok');
    expect(result.checks.database).toBe('ok');
    expect(result.checks.redis).toBe('not-configured');
    expect(result.uptimeSeconds).toBeGreaterThanOrEqual(0);
  });

  it('/health/ready reports ok=false when it degrades', async () => {
    query.mockRejectedValueOnce(new Error('connection refused'));
    const result = await controller.ready();
    expect(result.ok).toBe(false);
    expect(result.status).toBe('degraded');
  });

  it('/health/ready degrades when the database is down', async () => {
    query.mockRejectedValueOnce(new Error('connection refused'));
    const result = await controller.ready();
    expect(result.status).toBe('degraded');
    expect(result.checks.database).toBe('error');
  });

  it('/health/ready is 503 when redis is not configured', async () => {
    const res = { status: jest.fn() };
    const result = await controller.ready(res as never);
    expect(result.status).toBe('degraded');
    expect(result.checks.redis).toBe('not-configured');
    expect(res.status).toHaveBeenCalledWith(503);
  });

  describe('with a working redis client', () => {
    let readyController: HealthController;
    const ping = jest.fn().mockResolvedValue('PONG');

    beforeEach(async () => {
      const module: TestingModule = await Test.createTestingModule({
        controllers: [HealthController],
        providers: [
          { provide: DataSource, useValue: { query } },
          { provide: REDIS_CLIENT, useValue: { ping } },
        ],
      }).compile();
      readyController = module.get<HealthController>(HealthController);
    });

    it('/health/ready is 200/ok when database + redis are up', async () => {
      const res = { status: jest.fn() };
      const result = await readyController.ready(res as never);
      expect(result.ok).toBe(true);
      expect(result.status).toBe('ok');
      expect(result.checks).toEqual({ database: 'ok', redis: 'ok' });
      expect(res.status).not.toHaveBeenCalled();
    });

    it('/health/ready is 503 when redis ping fails', async () => {
      ping.mockRejectedValueOnce(new Error('ECONNREFUSED'));
      const res = { status: jest.fn() };
      const result = await readyController.ready(res as never);
      expect(result.status).toBe('degraded');
      expect(result.checks.redis).toBe('error');
      expect(res.status).toHaveBeenCalledWith(503);
    });

    it('/health/ready is 503 when the database is down', async () => {
      query.mockRejectedValueOnce(new Error('connection refused'));
      const res = { status: jest.fn() };
      const result = await readyController.ready(res as never);
      expect(result.status).toBe('degraded');
      expect(result.checks.database).toBe('error');
      expect(res.status).toHaveBeenCalledWith(503);
    });
  });
});
