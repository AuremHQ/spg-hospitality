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
    expect(result.status).toBe('ok');
    expect(result.checks.database).toBe('ok');
    expect(result.checks.redis).toBe('not-configured');
    expect(result.uptimeSeconds).toBeGreaterThanOrEqual(0);
  });

  it('/health/ready degrades when the database is down', async () => {
    query.mockRejectedValueOnce(new Error('connection refused'));
    const result = await controller.ready();
    expect(result.status).toBe('degraded');
    expect(result.checks.database).toBe('error');
  });
});
