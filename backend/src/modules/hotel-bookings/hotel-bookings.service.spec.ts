import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { Hotel } from '../../database/entities/hotel.entity';
import { HotelBooking } from '../../database/entities/hotel-booking.entity';
import { Room } from '../../database/entities/room.entity';
import { RoomAvailability } from '../../database/entities/room-availability.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import type { HotelsService } from '../hotels/hotels.service';
import { HOTEL_PAYMENT_ROUTE, HotelBookingsService } from './hotel-bookings.service';
import type { CreateHotelBookingDto } from './dto/create-hotel-booking.dto';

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

const CHECK_IN = '2027-02-01';
const CHECK_OUT = '2027-02-03'; // 2 nights

const hotelRow = {
  id: 'h-1',
  name: 'Placeholder Hotel — CP',
  status: 'approved',
  adminUserId: 'u-hotel-admin',
  policies: { cancellation: { freeUntilDaysBefore: 2, partialRefundPercent: 50 } },
} as unknown as Hotel;

const roomRow = {
  id: 'r-1',
  hotelId: 'h-1',
  roomType: 'Deluxe',
  maxGuests: 2,
  pricePerNight: 5000,
} as Room;

function availabilityRow(date: string, roomsFree: number, priceForDate?: number): RoomAvailability {
  return { id: `a-${date}`, roomId: 'r-1', date, roomsFree, priceForDate } as RoomAvailability;
}

function bookingRow(overrides: Partial<HotelBooking> = {}): HotelBooking {
  return {
    id: 'hb-1',
    customerId: 'u-cust',
    hotelId: 'h-1',
    roomId: 'r-1',
    checkIn: CHECK_IN,
    checkOut: CHECK_OUT,
    guests: 2,
    rooms: 1,
    totalPrice: 10000,
    status: 'pending',
    paymentRoute: 'qr-direct',
    ...overrides,
  } as HotelBooking;
}

function baseDto(overrides: Partial<CreateHotelBookingDto> = {}): CreateHotelBookingDto {
  return {
    hotelId: 'h-1',
    roomId: 'r-1',
    checkIn: CHECK_IN,
    checkOut: CHECK_OUT,
    guests: 2,
    ...overrides,
  };
}

describe('HotelBookingsService', () => {
  let hotelBookings: MockRepo;
  let hotels: MockRepo;
  let rooms: MockRepo;
  let availability: MockRepo;
  let managerRepos: Map<unknown, MockRepo>;
  let dataSource: { transaction: jest.Mock };
  let events: { emitEvent: jest.Mock };
  let hotelsService: HotelsService;
  let service: HotelBookingsService;

  beforeEach(() => {
    hotelBookings = mockRepo();
    hotels = mockRepo();
    rooms = mockRepo();
    availability = mockRepo();
    managerRepos = new Map<unknown, MockRepo>([
      [HotelBooking, hotelBookings],
      [RoomAvailability, availability],
    ]);
    const manager = {
      getRepository: jest.fn((entity: unknown) => managerRepos.get(entity)),
    } as unknown as EntityManager;
    dataSource = { transaction: jest.fn((cb: (m: EntityManager) => unknown) => cb(manager)) };
    events = { emitEvent: jest.fn() };
    hotelsService = {
      assertHotelAccess: jest.fn((hotel: Hotel, u: JwtPayload) => {
        if (u.role === 'super_admin') return;
        if (u.role !== 'hotel_admin' || hotel.adminUserId !== u.sub) {
          throw new ForbiddenException('This hotel is not yours');
        }
      }),
    } as unknown as HotelsService;
    service = new HotelBookingsService(
      hotelBookings as never,
      hotels as never,
      rooms as never,
      availability as never,
      dataSource as never,
      events as never,
      hotelsService,
    );

    hotels.findOne.mockResolvedValue(hotelRow);
    rooms.findOne.mockResolvedValue(roomRow);
    availability.find.mockResolvedValue([
      availabilityRow('2027-02-01', 3),
      availabilityRow('2027-02-02', 3),
    ]);
    hotelBookings.find.mockResolvedValue([]);
    hotelBookings.save.mockImplementation((entity: unknown) =>
      Promise.resolve({ ...(entity as object), id: 'hb-1' }),
    );
    hotelBookings.findOne.mockResolvedValue(bookingRow());
  });

  describe('create', () => {
    it('creates a pending booking at nights × rate, taxes ₹0, route qr-direct', async () => {
      const { booking, price } = await service.create(baseDto(), user('u-cust', 'customer'));
      expect(booking.status).toBe('pending');
      expect(booking.totalPrice).toBe(10000);
      expect(booking.paymentRoute).toBe(HOTEL_PAYMENT_ROUTE);
      expect(price).toEqual({
        nights: 2,
        subtotal: 10000,
        taxes: 0,
        totalPrice: 10000,
        nightlyRates: [5000, 5000],
      });
      // Customer confirmation + hotel new-booking alert, push + WhatsApp each.
      expect(events.emitEvent).toHaveBeenCalledTimes(4);
      expect(events.emitEvent).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'hotel_booking_created', userId: 'u-cust' }),
      );
      expect(events.emitEvent).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'hotel_booking_created', userId: 'u-hotel-admin' }),
      );
    });

    it('uses the per-date price when the hotel set one', async () => {
      availability.find.mockResolvedValue([
        availabilityRow('2027-02-01', 3, 6000),
        availabilityRow('2027-02-02', 3),
      ]);
      const { booking } = await service.create(baseDto(), user('u-cust', 'customer'));
      expect(booking.totalPrice).toBe(11000);
    });

    it('multiplies by the room count', async () => {
      const { booking } = await service.create(baseDto({ rooms: 2 }), user('u-cust', 'customer'));
      expect(booking.totalPrice).toBe(20000);
    });

    it('rejects a date with no availability row', async () => {
      availability.find.mockResolvedValue([availabilityRow('2027-02-01', 3)]);
      await expect(service.create(baseDto(), user('u-cust', 'customer'))).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('rejects a fully-booked date', async () => {
      availability.find.mockResolvedValue([
        availabilityRow('2027-02-01', 3),
        availabilityRow('2027-02-02', 0),
      ]);
      await expect(service.create(baseDto(), user('u-cust', 'customer'))).rejects.toThrow(
        'Only 0 room(s) free on 2027-02-02',
      );
    });

    it('counts rooms held by overlapping pending bookings', async () => {
      availability.find.mockResolvedValue([
        availabilityRow('2027-02-01', 1),
        availabilityRow('2027-02-02', 1),
      ]);
      hotelBookings.find.mockResolvedValue([
        bookingRow({ id: 'hb-other', status: 'pending', rooms: 1 }),
      ]);
      await expect(service.create(baseDto(), user('u-cust', 'customer'))).rejects.toThrow(
        'Only 0 room(s) free on 2027-02-01',
      );
    });

    it('rejects guests over maxGuests × rooms', async () => {
      await expect(
        service.create(baseDto({ guests: 5, rooms: 2 }), user('u-cust', 'customer')),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects past check-in and check-out on/before check-in', async () => {
      await expect(
        service.create(
          baseDto({ checkIn: '2020-01-01', checkOut: '2020-01-02' }),
          user('u-cust', 'customer'),
        ),
      ).rejects.toThrow('past');
      await expect(
        service.create(baseDto({ checkOut: CHECK_IN }), user('u-cust', 'customer')),
      ).rejects.toThrow('checkOut must be after checkIn');
    });

    it('rejects an unapproved hotel and an unknown room', async () => {
      hotels.findOne.mockResolvedValue({ ...hotelRow, status: 'pending' });
      await expect(service.create(baseDto(), user('u-cust', 'customer'))).rejects.toThrow(
        'not taking bookings yet',
      );
      hotels.findOne.mockResolvedValue(hotelRow);
      rooms.findOne.mockResolvedValue(null);
      await expect(service.create(baseDto(), user('u-cust', 'customer'))).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('confirm', () => {
    it('decrements rooms_free for every night inside a transaction', async () => {
      const saved = await service.confirm('hb-1', user('u-hotel-admin', 'hotel_admin'));
      expect(dataSource.transaction).toHaveBeenCalled();
      expect(saved.status).toBe('confirmed');
      const savedRows = availability.save.mock.calls.map((c) => c[0] as RoomAvailability);
      expect(savedRows).toHaveLength(2);
      expect(savedRows.every((r) => r.roomsFree === 2)).toBe(true);
      expect(events.emitEvent).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'hotel_booking_confirmed', userId: 'u-cust' }),
      );
    });

    it('refuses to confirm a booking that is not pending', async () => {
      hotelBookings.findOne.mockResolvedValue(bookingRow({ status: 'confirmed' }));
      await expect(
        service.confirm('hb-1', user('u-hotel-admin', 'hotel_admin')),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it('refuses to confirm when the rooms sold out after creation', async () => {
      availability.find.mockResolvedValue([
        availabilityRow('2027-02-01', 0),
        availabilityRow('2027-02-02', 3),
      ]);
      await expect(service.confirm('hb-1', user('u-hotel-admin', 'hotel_admin'))).rejects.toThrow(
        'Only 0 room(s) free on 2027-02-01',
      );
    });

    it('refuses a hotel admin confirming another hotel’s booking', async () => {
      await expect(service.confirm('hb-1', user('u-other', 'hotel_admin'))).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });
  });

  describe('cancel', () => {
    it('restores rooms_free for a confirmed booking and reports a free cancellation', async () => {
      const state = bookingRow({ status: 'confirmed' });
      hotelBookings.findOne.mockResolvedValue(state);
      availability.find.mockResolvedValue([
        availabilityRow('2027-02-01', 1),
        availabilityRow('2027-02-02', 1),
      ]);
      const result = await service.cancel('hb-1', user('u-cust', 'customer'), {
        reason: 'Plans changed',
      });
      expect(result.booking.status).toBe('cancelled');
      expect(result.cancellation.outcome).toBe('free');
      expect(result.cancellation.refundPercent).toBe(100);
      const savedRows = availability.save.mock.calls.map((c) => c[0] as RoomAvailability);
      expect(savedRows.every((r) => r.roomsFree === 2)).toBe(true);
      expect(events.emitEvent).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'hotel_booking_cancelled', userId: 'u-cust' }),
      );
    });

    it('does not touch availability for a pending booking', async () => {
      const result = await service.cancel('hb-1', user('u-cust', 'customer'), {
        reason: 'Changed mind',
      });
      expect(result.booking.status).toBe('cancelled');
      expect(dataSource.transaction).not.toHaveBeenCalled();
      expect(availability.save).not.toHaveBeenCalled();
    });

    it('reports the partial outcome when cancelling inside the free window', async () => {
      // Check-in tomorrow: 0–1 days before, inside the 2-day free window,
      // so the hotel's 50% partial refund applies.
      const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
      const dayAfter = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
      const state = bookingRow({ status: 'confirmed', checkIn: tomorrow, checkOut: dayAfter });
      hotelBookings.findOne.mockResolvedValue(state);
      const result = await service.cancel('hb-1', user('u-cust', 'customer'), {
        reason: 'Changed mind',
      });
      expect(result.cancellation.outcome).toBe('partial');
      expect(result.cancellation.refundPercent).toBe(50);
    });

    it('refuses a stranger cancelling someone else’s booking', async () => {
      await expect(
        service.cancel('hb-1', user('u-stranger', 'customer'), { reason: 'No' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('refuses to cancel a completed booking', async () => {
      hotelBookings.findOne.mockResolvedValue(bookingRow({ status: 'completed' }));
      await expect(
        service.cancel('hb-1', user('u-cust', 'customer'), { reason: 'No' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('noShow / complete', () => {
    it('marks a confirmed booking no-show', async () => {
      hotelBookings.findOne.mockResolvedValue(bookingRow({ status: 'confirmed' }));
      const saved = await service.noShow('hb-1', user('u-hotel-admin', 'hotel_admin'));
      expect(saved.status).toBe('no-show');
    });

    it('completes a confirmed booking and asks for a review', async () => {
      hotelBookings.findOne.mockResolvedValue(bookingRow({ status: 'confirmed' }));
      const saved = await service.complete('hb-1', user('u-hotel-admin', 'hotel_admin'));
      expect(saved.status).toBe('completed');
      expect(events.emitEvent).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'hotel_review_request', userId: 'u-cust' }),
      );
    });
  });

  describe('listForHotel', () => {
    it('resolves "me" to the caller’s own hotel', async () => {
      hotelBookings.find.mockResolvedValue([bookingRow()]);
      const result = await service.listForHotel('me', user('u-hotel-admin', 'hotel_admin'));
      expect(result).toHaveLength(1);
      expect(hotels.findOne).toHaveBeenCalledWith({ where: { adminUserId: 'u-hotel-admin' } });
    });
  });

  describe('booking display extras (merge fix, Phase 5)', () => {
    it('listMine carries hotelName, roomType and the policy line', async () => {
      hotelBookings.find.mockResolvedValue([bookingRow()]);
      hotels.find.mockResolvedValue([hotelRow]);
      rooms.find.mockResolvedValue([roomRow]);
      const [view] = await service.listMine('u-cust');
      expect(view.hotelName).toBe('Placeholder Hotel — CP');
      expect(view.roomType).toBe('Deluxe');
      expect(view.cancellationPolicy).toBe(
        'Free cancellation up to 2 days before check-in. Partial refund 50% after that.',
      );
    });

    it('listForHotel enriches the same way', async () => {
      hotelBookings.find.mockResolvedValue([bookingRow()]);
      hotels.find.mockResolvedValue([hotelRow]);
      rooms.find.mockResolvedValue([roomRow]);
      const [view] = await service.listForHotel('me', user('u-hotel-admin', 'hotel_admin'));
      expect(view.hotelName).toBe('Placeholder Hotel — CP');
      expect(view.roomType).toBe('Deluxe');
    });

    it('leaves the extras null when the hotel or room is gone', async () => {
      hotelBookings.find.mockResolvedValue([bookingRow()]);
      hotels.find.mockResolvedValue([]);
      rooms.find.mockResolvedValue([]);
      const [view] = await service.listMine('u-cust');
      expect(view.hotelName).toBeNull();
      expect(view.roomType).toBeNull();
      expect(view.cancellationPolicy).toBeNull();
    });
  });
});
