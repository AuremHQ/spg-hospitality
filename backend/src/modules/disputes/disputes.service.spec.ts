import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { JwtPayload } from '../auth/jwt.strategy';
import { DisputesService } from './disputes.service';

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

describe('DisputesService', () => {
  let payments: MockRepo;
  let bookings: MockRepo;
  let hotelBookings: MockRepo;
  let restaurants: MockRepo;
  let service: DisputesService;
  const superAdmin = user('u-super', 'super_admin') as JwtPayload;
  const owner = user('u-owner', 'restaurant_admin') as JwtPayload;
  const other = user('u-other', 'restaurant_admin') as JwtPayload;

  const disputed = {
    id: 'pay-1',
    bookingId: 'b-1',
    restaurantId: 'r-1',
    amount: 1200,
    method: 'UPI',
    utr: 'UTR123456789',
    screenshotUrl: 'https://example.invalid/shot.png',
    status: 'disputed',
    recordedAt: new Date('2026-12-04T10:00:00Z'),
  };

  beforeEach(() => {
    payments = mockRepo();
    bookings = mockRepo();
    hotelBookings = mockRepo();
    restaurants = mockRepo();
    restaurants.findOne.mockResolvedValue({ id: 'r-1', adminUserId: 'u-owner' });
    bookings.findOne.mockResolvedValue({ id: 'b-1', restaurantId: 'r-1', status: 'confirmed' });
    hotelBookings.findOne.mockResolvedValue(null);
    service = new DisputesService(
      payments as never,
      bookings as never,
      hotelBookings as never,
      restaurants as never,
    );
  });

  it('lists disputed payments with evidence and the booking — bare array', async () => {
    payments.find.mockResolvedValue([{ ...disputed }]);
    const out = await service.listDisputes(superAdmin);
    expect(out).toHaveLength(1);
    expect(out[0].evidence).toEqual({
      utr: 'UTR123456789',
      screenshotUrl: 'https://example.invalid/shot.png',
    });
    expect(out[0].bookingKind).toBe('restaurant');
    expect(out[0].booking).toMatchObject({ id: 'b-1' });
    expect(out[0].resolution).toEqual({ note: null, resolvedAt: null, resolvedBy: null });
  });

  it('a restaurant admin sees only their own restaurant disputes', async () => {
    payments.find.mockResolvedValue([{ ...disputed }]);
    expect(await service.listDisputes(owner)).toHaveLength(1);
    await expect(service.listDisputes(other)).rejects.toThrow(ForbiddenException);
  });

  it("resolves the admin panel's literal 'me' to the caller's restaurant (merge fix)", async () => {
    payments.find.mockResolvedValue([
      { ...disputed },
      { ...disputed, id: 'pay-2', restaurantId: 'r-2' },
    ]);
    const out = await service.listDisputes(owner, { restaurantId: 'me' });
    expect(out).toHaveLength(1);
    expect(out[0].payment.id).toBe('pay-1');
  });

  it('resolve records the note and leaves the payment status disputed', async () => {
    const row = { ...disputed };
    payments.findOne.mockResolvedValue(row);
    const out = await service.resolveDispute(
      'pay-1',
      { resolutionNote: 'Restaurant confirmed receipt' },
      superAdmin,
    );
    expect(out.payment.status).toBe('disputed');
    expect(out.resolution.note).toBe('Restaurant confirmed receipt');
    expect(out.resolution.resolvedBy).toBe('u-super');
    expect(out.resolution.resolvedAt).toBeInstanceOf(Date);
  });

  it('resolve is super-admin only and 404s on a non-disputed payment', async () => {
    payments.findOne.mockResolvedValue({ ...disputed });
    await expect(service.resolveDispute('pay-1', { resolutionNote: 'x' }, owner)).rejects.toThrow(
      ForbiddenException,
    );
    payments.findOne.mockResolvedValue(null);
    await expect(
      service.resolveDispute('pay-x', { resolutionNote: 'x' }, superAdmin),
    ).rejects.toThrow(NotFoundException);
  });
});
