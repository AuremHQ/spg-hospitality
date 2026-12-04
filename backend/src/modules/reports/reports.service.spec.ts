import { ForbiddenException } from '@nestjs/common';
import type { JwtPayload } from '../auth/jwt.strategy';
import { ReportsService } from './reports.service';

type MockRepo = {
  find: jest.Mock;
  findOne: jest.Mock;
  save: jest.Mock;
  create: jest.Mock;
  delete: jest.Mock;
};

function mockRepo(): MockRepo {
  return {
    find: jest.fn(),
    findOne: jest.fn(),
    save: jest.fn((entity: unknown) => Promise.resolve(entity)),
    create: jest.fn((values: unknown) => values),
    delete: jest.fn(() => Promise.resolve({ affected: 1 })),
  } as unknown as MockRepo;
}

function user(sub: string, role: string): { sub: string; role: string } {
  return { sub, role };
}

describe('ReportsService', () => {
  let payments: MockRepo;
  let restaurants: MockRepo;
  let service: ReportsService;
  const superAdmin = user('u-super', 'super_admin') as JwtPayload;
  const owner = user('u-owner', 'restaurant_admin') as JwtPayload;

  beforeEach(() => {
    payments = mockRepo();
    restaurants = mockRepo();
    restaurants.findOne.mockResolvedValue({ id: 'r-1', adminUserId: 'u-owner' });
    // 2026-12-05T02:00:00Z is Dec 4 21:00 in EST — the UTC calendar
    // date (Dec 5) must win, not the local date.
    payments.find.mockResolvedValue([
      { id: 'p-1', restaurantId: 'r-1', amount: 1000, method: 'UPI', status: 'confirmed', recordedAt: new Date('2026-12-04T10:00:00Z') },
      { id: 'p-2', restaurantId: 'r-1', amount: 500, method: 'UPI', status: 'confirmed', recordedAt: new Date('2026-12-05T02:00:00Z') },
      { id: 'p-3', restaurantId: 'r-1', amount: 300, method: 'UPI', status: 'disputed', recordedAt: new Date('2026-12-04T12:00:00Z') },
      { id: 'p-4', restaurantId: 'r-2', amount: 800, method: 'UPI', status: 'confirmed', recordedAt: new Date('2026-12-04T13:00:00Z') },
    ]);
    service = new ReportsService(payments as never, restaurants as never);
  });

  it('payments-per-day groups by UTC calendar date and restaurant', async () => {
    const out = await service.paymentsPerDay({}, superAdmin);
    expect(out.items).toEqual([
      { date: '2026-12-04', restaurantId: 'r-1', count: 2, totalAmount: 1300, confirmedAmount: 1000, disputedCount: 1 },
      { date: '2026-12-04', restaurantId: 'r-2', count: 1, totalAmount: 800, confirmedAmount: 800, disputedCount: 0 },
      { date: '2026-12-05', restaurantId: 'r-1', count: 1, totalAmount: 500, confirmedAmount: 500, disputedCount: 0 },
    ]);
    expect(out.meta).toEqual({ total: 3, page: 1, limit: 20 });
  });

  it('average bill uses confirmed payments only', async () => {
    const out = await service.averageBill({}, superAdmin);
    expect(out.items).toEqual([
      { restaurantId: 'r-1', payments: 2, totalAmount: 1500, averageBill: 750 },
      { restaurantId: 'r-2', payments: 1, totalAmount: 800, averageBill: 800 },
    ]);
  });

  it('payment-method split reports what is actually there (all UPI)', async () => {
    expect(await service.paymentMethods({}, superAdmin)).toEqual([
      { method: 'UPI', count: 4, totalAmount: 2600 },
    ]);
  });

  it('disputed payments lists newest first, paginated', async () => {
    const out = await service.disputedPayments({}, superAdmin);
    expect(out.items.map((p) => p.id)).toEqual(['p-3']);
    expect(out.meta.total).toBe(1);
  });

  it('resolves "me" and scopes to the owning restaurant; unscoped is super-admin only', async () => {
    const out = await service.paymentsPerDay({ restaurantId: 'me' }, owner);
    expect(out.meta.total).toBe(2);
    await expect(service.paymentsPerDay({}, owner)).rejects.toThrow(ForbiddenException);
  });
});
