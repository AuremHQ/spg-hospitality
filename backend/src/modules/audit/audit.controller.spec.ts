import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import { AuditController } from './audit.controller';
import type { AuditService } from './audit.service';

describe('AuditController', () => {
  const service = {
    dataHealth: jest.fn().mockResolvedValue({ checks: {} }),
    security: jest.fn().mockReturnValue({ routeCount: 0 }),
    listWorkerLogs: jest.fn().mockResolvedValue([]),
  } as unknown as AuditService & {
    dataHealth: jest.Mock;
    security: jest.Mock;
    listWorkerLogs: jest.Mock;
  };
  const controller = new AuditController(service);
  const user = { sub: 'u-admin', role: 'super_admin' } as never;

  it('is super_admin only (roles metadata)', () => {
    const roles = new Reflector().get<string[]>(ROLES_KEY, AuditController);
    expect(roles).toEqual(['super_admin']);
  });

  it('delegates data-health to the service', async () => {
    await controller.dataHealth(user);
    expect(service.dataHealth).toHaveBeenCalledTimes(1);
  });

  it('delegates security to the service', () => {
    controller.security(user);
    expect(service.security).toHaveBeenCalledTimes(1);
  });

  it('caps worker-logs limit at the service default when unparseable', async () => {
    await controller.workerLogs(user, 'abc');
    expect(service.listWorkerLogs).toHaveBeenCalledWith(50);
    await controller.workerLogs(user, '10');
    expect(service.listWorkerLogs).toHaveBeenCalledWith(10);
  });
});
