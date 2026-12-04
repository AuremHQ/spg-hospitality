import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Booking } from '../../database/entities/booking.entity';
import { Payment } from '../../database/entities/payment.entity';
import { Restaurant } from '../../database/entities/restaurant.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import { RecordPaymentDto } from './dto/record-payment.dto';
import { PaymentsService } from './payments.service';

type MockRepo = {
  find: jest.Mock;
  findOne: jest.Mock;
  save: jest.Mock;
  create: jest.Mock;
};

function mockRepo(): MockRepo {
  return {
    find: jest.fn(),
    findOne: jest.fn(),
    save: jest.fn((entity: unknown) => Promise.resolve(entity)),
    create: jest.fn((values: unknown) => values),
  } as unknown as MockRepo;
}

function user(sub: string, role: string): JwtPayload {
  return { sub, role };
}

const moets = {
  id: 'r-moets',
  name: 'Moets Since 1965',
  adminUserId: 'u-rest-admin',
} as unknown as Restaurant;

function booking(overrides: Partial<Booking> = {}): Booking {
  return {
    id: 'b-1',
    customerId: 'u-customer',
    restaurantId: 'r-moets',
    bookedPrice: 2000,
    status: 'confirmed',
    ...overrides,
  } as Booking;
}

function payment(overrides: Partial<Payment> = {}): Payment {
  return {
    id: 'p-1',
    bookingId: 'b-1',
    restaurantId: 'r-moets',
    customerId: 'u-customer',
    amount: 1200,
    method: 'UPI',
    status: 'pending',
    settlementStatus: 'PENDING',
    recordedAt: new Date('2026-12-04T10:00:00Z'),
    ...overrides,
  } as Payment;
}

describe('PaymentsService', () => {
  let payments: MockRepo;
  let bookings: MockRepo;
  let restaurants: MockRepo;
  let hotelBookings: MockRepo;
  let hotels: MockRepo;
  let events: { emitEvent: jest.Mock };
  let service: PaymentsService;

  beforeEach(() => {
    payments = mockRepo();
    bookings = mockRepo();
    restaurants = mockRepo();
    hotelBookings = mockRepo();
    hotels = mockRepo();
    events = { emitEvent: jest.fn() };
    service = new PaymentsService(
      payments as never,
      bookings as never,
      restaurants as never,
      hotelBookings as never,
      hotels as never,
      events as never,
    );
    bookings.findOne.mockResolvedValue(booking());
    restaurants.findOne.mockResolvedValue(moets);
  });

  describe('record', () => {
    it('records a pending payment with settlement PENDING and notifies the restaurant', async () => {
      const saved = await service.record(
        'b-1',
        { amount: 1200, utr: '123456789012' },
        user('u-customer', 'customer'),
      );
      expect(payments.create).toHaveBeenCalledWith(
        expect.objectContaining({
          bookingId: 'b-1',
          restaurantId: 'r-moets',
          customerId: 'u-customer',
          amount: 1200,
          method: 'UPI',
          utr: '123456789012',
          status: 'pending',
          settlementStatus: 'PENDING',
        }),
      );
      expect(saved.status).toBe('pending');
      expect(events.emitEvent).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'payment_recorded', userId: 'u-rest-admin' }),
      );
    });

    it('404s when the booking does not exist', async () => {
      bookings.findOne.mockResolvedValue(null);
      await expect(
        service.record('b-missing', { amount: 100 }, user('u-customer', 'customer')),
      ).rejects.toThrow(NotFoundException);
    });

    it('forbids a customer who did not make the booking', async () => {
      await expect(
        service.record('b-1', { amount: 100 }, user('u-other', 'customer')),
      ).rejects.toThrow(ForbiddenException);
    });

    it('lets the restaurant admin record proof for their own restaurant', async () => {
      await service.record('b-1', { amount: 500 }, user('u-rest-admin', 'restaurant_admin'));
      expect(payments.create).toHaveBeenCalledWith(expect.objectContaining({ amount: 500 }));
    });
  });

  describe('listForBooking summary', () => {
    it('sums recorded/confirmed and flags the bill unsettled until confirmed >= bill', async () => {
      payments.find.mockResolvedValue([
        payment({ id: 'p-1', amount: 1200, status: 'confirmed' }),
        payment({ id: 'p-2', amount: 800, status: 'pending' }),
      ]);
      const result = await service.listForBooking('b-1', user('u-customer', 'customer'));
      expect(result.summary).toEqual({
        billAmount: 2000,
        totalRecorded: 2000,
        totalConfirmed: 1200,
        totalPending: 800,
        totalDisputed: 0,
        remaining: 800,
        billFullyConfirmed: false,
      });
    });

    it('marks the bill fully confirmed when sum(confirmed) >= bill (split bill)', async () => {
      payments.find.mockResolvedValue([
        payment({ id: 'p-1', amount: 1200, status: 'confirmed' }),
        payment({ id: 'p-2', amount: 800, status: 'confirmed' }),
      ]);
      const result = await service.listForBooking('b-1', user('u-rest-admin', 'restaurant_admin'));
      expect(result.summary.billFullyConfirmed).toBe(true);
      expect(result.summary.remaining).toBe(0);
    });

    it('returns null bill fields when the booking has no booked_price', async () => {
      bookings.findOne.mockResolvedValue(booking({ bookedPrice: undefined }));
      payments.find.mockResolvedValue([payment({ amount: 500, status: 'confirmed' })]);
      const result = await service.listForBooking('b-1', user('u-customer', 'customer'));
      expect(result.summary.billAmount).toBeNull();
      expect(result.summary.remaining).toBeNull();
      expect(result.summary.billFullyConfirmed).toBe(false);
    });
  });

  describe('listAll (admin queue)', () => {
    it('lists all payments for a super admin, newest first', async () => {
      payments.find.mockResolvedValue([payment({ id: 'p-2' }), payment({ id: 'p-1' })]);
      const rows = await service.listAll({}, user('u-super', 'super_admin'));
      expect(rows).toHaveLength(2);
      expect(payments.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: {}, order: { recordedAt: 'DESC' } }),
      );
    });

    it('filters by restaurant when given', async () => {
      payments.find.mockResolvedValue([payment()]);
      await service.listAll({ restaurantId: 'r-moets' }, user('u-super', 'super_admin'));
      expect(payments.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: { restaurantId: 'r-moets' } }),
      );
    });

    it('forbids non-super-admins', async () => {
      await expect(service.listAll({}, user('u-rest-admin', 'restaurant_admin'))).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('getOne', () => {
    it('returns the payment with JSON receipt data', async () => {
      payments.findOne.mockResolvedValue(payment({ utr: '123456789012' }));
      const result = await service.getOne('p-1', user('u-customer', 'customer'));
      expect(result.receipt).toEqual(
        expect.objectContaining({
          receiptNumber: 'p-1',
          bookingId: 'b-1',
          amount: 1200,
          method: 'UPI',
          utr: '123456789012',
          status: 'pending',
        }),
      );
    });

    it('404s on an unknown payment', async () => {
      payments.findOne.mockResolvedValue(null);
      await expect(service.getOne('p-nope', user('u-customer', 'customer'))).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('confirm', () => {
    it('confirms receipt and flips settlement to CONFIRMED', async () => {
      payments.findOne.mockResolvedValue(payment());
      const saved = await service.confirm('p-1', user('u-rest-admin', 'restaurant_admin'));
      expect(saved.status).toBe('confirmed');
      expect(saved.settlementStatus).toBe('CONFIRMED');
      expect(saved.confirmedAt).toBeInstanceOf(Date);
      expect(events.emitEvent).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'payment_confirmed', userId: 'u-customer' }),
      );
    });

    it('lets a super admin confirm any restaurant payment', async () => {
      payments.findOne.mockResolvedValue(payment());
      const saved = await service.confirm('p-1', user('u-super', 'super_admin'));
      expect(saved.status).toBe('confirmed');
    });

    it('forbids a restaurant admin from another restaurant', async () => {
      payments.findOne.mockResolvedValue(payment());
      await expect(
        service.confirm('p-1', user('u-other-admin', 'restaurant_admin')),
      ).rejects.toThrow(ForbiddenException);
    });

    it('forbids customers from confirming', async () => {
      payments.findOne.mockResolvedValue(payment());
      await expect(service.confirm('p-1', user('u-customer', 'customer'))).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('rejects confirming a non-pending payment', async () => {
      payments.findOne.mockResolvedValue(payment({ status: 'confirmed' }));
      await expect(
        service.confirm('p-1', user('u-rest-admin', 'restaurant_admin')),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('dispute', () => {
    it('flags a pending payment as disputed', async () => {
      payments.findOne.mockResolvedValue(payment());
      const saved = await service.dispute('p-1', user('u-rest-admin', 'restaurant_admin'));
      expect(saved.status).toBe('disputed');
      expect(events.emitEvent).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'payment_disputed' }),
      );
    });

    it('rejects disputing an already-disputed payment', async () => {
      payments.findOne.mockResolvedValue(payment({ status: 'disputed' }));
      await expect(
        service.dispute('p-1', user('u-rest-admin', 'restaurant_admin')),
      ).rejects.toThrow(ConflictException);
    });
  });
});

describe('RecordPaymentDto validation', () => {
  async function errorsFor(input: Record<string, unknown>) {
    return validate(plainToInstance(RecordPaymentDto, input));
  }

  it('accepts a 12-digit UTR', async () => {
    expect(await errorsFor({ amount: 100, utr: '123456789012' })).toHaveLength(0);
  });

  it('rejects a short, long, or non-digit UTR', async () => {
    expect(await errorsFor({ amount: 100, utr: '12345' })).toHaveLength(1);
    expect(await errorsFor({ amount: 100, utr: '1234567890123' })).toHaveLength(1);
    expect(await errorsFor({ amount: 100, utr: '12345678901A' })).toHaveLength(1);
  });

  it('rejects zero or negative amounts and non-UPI methods', async () => {
    expect(await errorsFor({ amount: 0 })).toHaveLength(1);
    expect(await errorsFor({ amount: -50 })).toHaveLength(1);
    expect(await errorsFor({ amount: 100, method: 'CARD' })).toHaveLength(1);
  });
});
