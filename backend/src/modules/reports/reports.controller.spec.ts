import type { JwtPayload } from '../auth/jwt.strategy';
import { ReportsController } from './reports.controller';
import type { ReportsService } from './reports.service';

describe('ReportsController', () => {
  let service: jest.Mocked<ReportsService>;
  let controller: ReportsController;
  const admin = { sub: 'u-super', role: 'super_admin' } as JwtPayload;

  beforeEach(() => {
    service = {
      paymentsPerDay: jest.fn(),
      averageBill: jest.fn(),
      paymentMethods: jest.fn(),
      disputedPayments: jest.fn(),
    } as unknown as jest.Mocked<ReportsService>;
    controller = new ReportsController(service);
  });

  it('delegates every report endpoint with query + caller', async () => {
    const q = { from: '2026-12-01', to: '2026-12-31' };
    await controller.paymentsPerDay(q, admin);
    expect(service.paymentsPerDay).toHaveBeenCalledWith(q, admin);
    await controller.averageBill(q, admin);
    expect(service.averageBill).toHaveBeenCalledWith(q, admin);
    await controller.paymentMethods(q, admin);
    expect(service.paymentMethods).toHaveBeenCalledWith(q, admin);
    await controller.disputedPayments(q, admin);
    expect(service.disputedPayments).toHaveBeenCalledWith(q, admin);
  });
});
