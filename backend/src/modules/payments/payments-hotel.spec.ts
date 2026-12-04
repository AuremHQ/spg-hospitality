import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { HotelBooking } from '../../database/entities/hotel-booking.entity';
import { Payment } from '../../database/entities/payment.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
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

const hotelBooking = {
  id: 'hb-1',
  customerId: 'u-cust',
  hotelId: 'h-1',
  roomId: 'r-1',
  checkIn: '2027-02-01',
  checkOut: '2027-02-03',
  guests: 2,
  rooms: 1,
  totalPrice: 10000,
  status: 'confirmed',
  paymentRoute: 'qr-direct',
} as HotelBooking;

const hotelRow = { id: 'h-1', name: 'Placeholder Hotel — CP', adminUserId: 'u-hotel-admin' };

function hotelPayment(overrides: Partial<Payment> = {}): Payment {
  return {
    id: 'p-h1',
    hotelBookingId: 'hb-1',
    hotelId: 'h-1',
    customerId: 'u-cust',
    amount: 10000,
    method: 'UPI',
    status: 'pending',
    settlementStatus: 'PENDING',
    recordedAt: new Date('2026-12-04T10:00:00Z'),
    ...overrides,
  } as Payment;
}

describe('PaymentsService — hotel payments (Phase 5)', () => {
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
    hotelBookings.findOne.mockResolvedValue(hotelBooking);
    hotels.findOne.mockResolvedValue(hotelRow);
    payments.save.mockImplementation((entity: unknown) =>
      Promise.resolve({ ...(entity as object), id: 'p-h1' }),
    );
  });

  describe('recordForHotelBooking', () => {
    it('records a pending hotel payment and notifies the hotel admin', async () => {
      const saved = await service.recordForHotelBooking(
        'hb-1',
        { amount: 10000, utr: '123456789012' },
        user('u-cust', 'customer'),
      );
      expect(saved.status).toBe('pending');
      expect(saved.settlementStatus).toBe('PENDING');
      expect(saved.hotelBookingId).toBe('hb-1');
      expect(saved.grossAmount).toBe(10000);
      expect(events.emitEvent).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'payment_recorded', userId: 'u-hotel-admin' }),
      );
    });

    it('404s on an unknown hotel booking', async () => {
      hotelBookings.findOne.mockResolvedValue(null);
      await expect(
        service.recordForHotelBooking('hb-nope', { amount: 100 }, user('u-cust', 'customer')),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('refuses a stranger recording a payment on someone else’s stay', async () => {
      await expect(
        service.recordForHotelBooking('hb-1', { amount: 100 }, user('u-stranger', 'customer')),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('listForHotelBooking', () => {
    it('summarises against the frozen totalPrice', async () => {
      payments.find.mockResolvedValue([
        hotelPayment({ status: 'confirmed', amount: 6000 }),
        hotelPayment({ id: 'p-h2', status: 'pending', amount: 4000 }),
      ]);
      const result = await service.listForHotelBooking('hb-1', user('u-cust', 'customer'));
      expect(result.summary.billAmount).toBe(10000);
      expect(result.summary.totalConfirmed).toBe(6000);
      expect(result.summary.remaining).toBe(4000);
      expect(result.summary.billFullyConfirmed).toBe(false);
    });
  });

  describe('getOne / confirm / dispute for hotel payments', () => {
    it('returns a hotel receipt with hotel fields, no restaurant fields', async () => {
      payments.findOne.mockResolvedValue(hotelPayment({ utr: '123456789012' }));
      const result = await service.getOne('p-h1', user('u-cust', 'customer'));
      expect(result.receipt).toEqual(
        expect.objectContaining({
          receiptNumber: 'p-h1',
          bookingId: 'hb-1',
          restaurantId: null,
          hotelId: 'h-1',
          hotelBookingId: 'hb-1',
          amount: 10000,
        }),
      );
    });

    it('lets the hotel’s own admin confirm receipt', async () => {
      payments.findOne.mockResolvedValue(hotelPayment());
      const saved = await service.confirm('p-h1', user('u-hotel-admin', 'hotel_admin'));
      expect(saved.status).toBe('confirmed');
      expect(saved.settlementStatus).toBe('CONFIRMED');
      expect(events.emitEvent).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'payment_confirmed', userId: 'u-cust' }),
      );
    });

    it('refuses a restaurant admin confirming a hotel payment', async () => {
      payments.findOne.mockResolvedValue(hotelPayment());
      await expect(
        service.confirm('p-h1', user('u-rest-admin', 'restaurant_admin')),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('refuses to confirm an already-confirmed payment', async () => {
      payments.findOne.mockResolvedValue(hotelPayment({ status: 'confirmed' }));
      await expect(
        service.confirm('p-h1', user('u-hotel-admin', 'hotel_admin')),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('lets the hotel dispute a payment', async () => {
      payments.findOne.mockResolvedValue(hotelPayment());
      const saved = await service.dispute('p-h1', user('u-hotel-admin', 'hotel_admin'));
      expect(saved.status).toBe('disputed');
    });
  });
});
