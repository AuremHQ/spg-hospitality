import { ForbiddenException } from '@nestjs/common';
import type { JwtPayload } from '../auth/jwt.strategy';
import { AnalyticsService } from './analytics.service';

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

describe('AnalyticsService', () => {
  let bookings: MockRepo;
  let payments: MockRepo;
  let calls: MockRepo;
  let notifications: MockRepo;
  let tables: MockRepo;
  let rooms: MockRepo;
  let hotelBookings: MockRepo;
  let restaurants: MockRepo;
  let service: AnalyticsService;
  const superAdmin = user('u-super', 'super_admin') as JwtPayload;
  const owner = user('u-owner', 'restaurant_admin') as JwtPayload;

  beforeEach(() => {
    bookings = mockRepo();
    payments = mockRepo();
    calls = mockRepo();
    notifications = mockRepo();
    tables = mockRepo();
    rooms = mockRepo();
    hotelBookings = mockRepo();
    restaurants = mockRepo();
    restaurants.findOne.mockResolvedValue({ id: 'r-1', adminUserId: 'u-owner' });
    bookings.find.mockResolvedValue([
      { id: 'b-1', restaurantId: 'r-1', tableId: 't-1', date: '2026-12-04', status: 'confirmed' },
      { id: 'b-2', restaurantId: 'r-1', tableId: 't-2', date: '2026-12-04', status: 'completed' },
      { id: 'b-3', restaurantId: 'r-1', tableId: null, date: '2026-12-03', status: 'cancelled' },
    ]);
    payments.find.mockResolvedValue([
      { id: 'p-1', restaurantId: 'r-1', amount: 1000, status: 'confirmed', recordedAt: new Date('2026-12-04T10:00:00Z') },
      { id: 'p-2', restaurantId: 'r-1', amount: 500, status: 'confirmed', recordedAt: new Date('2026-12-04T11:00:00Z') },
      { id: 'p-3', restaurantId: 'r-1', amount: 999, status: 'disputed', recordedAt: new Date('2026-12-04T12:00:00Z') },
      { id: 'p-4', restaurantId: 'r-1', amount: 700, status: 'pending', recordedAt: new Date('2026-12-04T13:00:00Z') },
    ]);
    calls.find.mockResolvedValue([
      { id: 'c-1', restaurantId: 'r-1', outcome: 'connected', createdAt: new Date('2026-12-04T09:00:00Z') },
      { id: 'c-2', restaurantId: 'r-1', outcome: 'missed', createdAt: new Date('2026-12-04T09:30:00Z') },
    ]);
    notifications.find.mockResolvedValue([
      { id: 'n-1', status: 'delivered', createdAt: new Date('2026-12-04T09:00:00Z') },
      { id: 'n-2', status: 'read', createdAt: new Date('2026-12-04T09:00:00Z') },
      { id: 'n-3', status: 'failed', createdAt: new Date('2026-12-04T09:00:00Z') },
      { id: 'n-4', status: 'queued', createdAt: new Date('2026-12-04T09:00:00Z') },
    ]);
    tables.find.mockResolvedValue([
      { id: 't-1', restaurantId: 'r-1' },
      { id: 't-2', restaurantId: 'r-1' },
      { id: 't-3', restaurantId: 'r-1' },
      { id: 't-4', restaurantId: 'r-1' },
    ]);
    rooms.find.mockResolvedValue([{ id: 'rm-1' }, { id: 'rm-2' }]);
    hotelBookings.find.mockResolvedValue([
      { id: 'h-1', roomId: 'rm-1', checkIn: '2026-12-04', checkOut: '2026-12-05', status: 'confirmed' },
    ]);
    service = new AnalyticsService(
      bookings as never, payments as never, calls as never, notifications as never,
      tables as never, rooms as never, hotelBookings as never, restaurants as never,
    );
  });

  it('aggregates bookings, revenue, occupancy, calls and delivery rate', async () => {
    const out = await service.getOverview({ restaurantId: 'r-1' }, superAdmin);
    expect(out.bookings.total).toBe(3);
    expect(out.bookings.byStatus).toEqual({ confirmed: 1, completed: 1, cancelled: 1 });
    expect(out.bookings.trend).toEqual([
      { date: '2026-12-03', count: 1 },
      { date: '2026-12-04', count: 2 },
    ]);
    expect(out.revenue).toEqual({ totalConfirmed: 1500, confirmedCount: 2, currency: 'INR' });
    expect(out.occupancy.tables).toEqual({ total: 4, booked: 2, rate: 0.5 });
    expect(out.occupancy.rooms).toEqual({ total: 2, booked: 1, rate: 0.5 });
    expect(out.calls).toEqual({ total: 2, byOutcome: { connected: 1, missed: 1 } });
    // delivered + read (2) over attempted (3, queued excluded) = 0.67
    expect(out.notifications).toEqual({ total: 4, delivered: 2, deliveryRate: 0.67 });
  });

  it('resolves literal "me" for the owning restaurant admin', async () => {
    const out = await service.getOverview({ restaurantId: 'me' }, owner);
    expect(out.scope.restaurantId).toBe('r-1');
  });

  it('forbids an unscoped view for a restaurant admin, allows it for super admin', async () => {
    await expect(service.getOverview({}, owner)).rejects.toThrow(ForbiddenException);
    const out = await service.getOverview({}, superAdmin);
    expect(out.scope.restaurantId).toBeNull();
  });

  it('a date range filters bookings and payments by calendar date', async () => {
    const out = await service.getOverview({ restaurantId: 'r-1', from: '2026-12-04', to: '2026-12-04' }, superAdmin);
    expect(out.bookings.total).toBe(2);
    expect(out.bookings.trend).toEqual([{ date: '2026-12-04', count: 2 }]);
    expect(out.revenue.confirmedCount).toBe(2);
  });
});
