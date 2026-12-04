import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { Booking } from '../../database/entities/booking.entity';
import { OperatingHours } from '../../database/entities/operating-hours.entity';
import { Restaurant } from '../../database/entities/restaurant.entity';
import { RestaurantTable } from '../../database/entities/table.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import { BookingsService } from './bookings.service';
import type { CreateBookingDto } from './dto/create-booking.dto';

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
    delete: jest.fn(),
  } as unknown as MockRepo;
}

const FUTURE_DATE = '2027-01-15'; // a Friday — safely in the future for the test run

function hoursFor(open: string, close: string): OperatingHours[] {
  return [0, 1, 2, 3, 4, 5, 6].map(
    (dayOfWeek) =>
      ({
        id: `h-${dayOfWeek}`,
        restaurantId: 'r-moets',
        dayOfWeek,
        openTime: open,
        closeTime: close,
        isClosed: false,
      }) as OperatingHours,
  );
}

function table(id: string, seats: number, extra: Partial<RestaurantTable> = {}): RestaurantTable {
  return {
    id,
    restaurantId: 'r-moets',
    area: 'indoor',
    seats,
    status: 'free',
    walkinHold: false,
    ...extra,
  } as RestaurantTable;
}

const moets = {
  id: 'r-moets',
  name: 'Moets Since 1965',
  priceForTwo: 2000,
  status: 'approved',
  adminUserId: 'u-rest-admin',
} as unknown as Restaurant;

function baseDto(overrides: Partial<CreateBookingDto> = {}): CreateBookingDto {
  return {
    restaurantId: 'r-moets',
    date: FUTURE_DATE,
    timeSlot: '19:00',
    partySize: 2,
    ...overrides,
  };
}

function user(sub: string, role: string): JwtPayload {
  return { sub, role };
}

describe('BookingsService', () => {
  let bookings: MockRepo;
  let restaurants: MockRepo;
  let tables: MockRepo;
  let hours: MockRepo;
  let managerRepos: Map<unknown, MockRepo>;
  let dataSource: { transaction: jest.Mock };
  let events: { emitEvent: jest.Mock };
  let service: BookingsService;

  beforeEach(() => {
    bookings = mockRepo();
    restaurants = mockRepo();
    tables = mockRepo();
    hours = mockRepo();
    managerRepos = new Map<unknown, MockRepo>([
      [Booking, bookings],
      [Restaurant, restaurants],
      [RestaurantTable, tables],
      [OperatingHours, hours],
    ]);
    const manager = {
      getRepository: jest.fn((entity: unknown) => managerRepos.get(entity)),
    } as unknown as EntityManager;
    dataSource = { transaction: jest.fn((cb: (m: EntityManager) => unknown) => cb(manager)) };
    events = { emitEvent: jest.fn() };
    service = new BookingsService(
      bookings as never,
      restaurants as never,
      tables as never,
      hours as never,
      dataSource as never,
      events as never,
    );

    restaurants.findOne.mockResolvedValue(moets);
    hours.find.mockResolvedValue(hoursFor('12:00', '23:00'));
    tables.find.mockResolvedValue([
      table('t-8', 8),
      table('t-2', 2),
      table('t-4', 4),
      table('t-12', 12),
    ]);
    bookings.find.mockResolvedValue([]);
    bookings.save.mockImplementation((entity: unknown) =>
      Promise.resolve({ ...(entity as object), id: 'b-1' }),
    );
  });

  describe('create', () => {
    it('FIT confirms instantly, picks the smallest fitting table, snapshots price_for_two', async () => {
      const saved = await service.create(baseDto(), user('u-cust', 'customer'));
      expect(saved.status).toBe('confirmed');
      expect(saved.approvalNeeded).toBe(false);
      expect(saved.tableId).toBe('t-2');
      expect(saved.bookedPrice).toBe(2000);
      expect(saved.bookingChannel).toBe('direct');
      expect(saved.bookingType).toBe('FIT');
    });

    it('GROUP stays pending with approvalNeeded, snapshots the group rate', async () => {
      const saved = await service.create(
        baseDto({
          bookingType: 'GROUP',
          partySize: 12,
          groupRate: 15000,
          groupContactPerson: 'Asha',
        }),
        user('u-cust', 'customer'),
      );
      expect(saved.status).toBe('pending');
      expect(saved.approvalNeeded).toBe(true);
      expect(saved.bookedPrice).toBe(15000);
      expect(saved.groupSize).toBe(12);
    });

    it('GROUP with no group rate snapshots null — never invents a price', async () => {
      const saved = await service.create(
        baseDto({ bookingType: 'GROUP', partySize: 12 }),
        user('u-cust', 'customer'),
      );
      // The service passes null (unknown price) to TypeORM, which stores NULL;
      // the mock repo returns the value verbatim, so accept null or undefined.
      expect(saved.bookedPrice ?? null).toBeNull();
    });

    it('emits booking_created to the guest by push + WhatsApp after the commit', async () => {
      await service.create(baseDto(), user('u-cust', 'customer'));
      expect(events.emitEvent).toHaveBeenCalledTimes(2);
      const channels = events.emitEvent.mock.calls.map((c) => c[0].channel);
      expect(channels).toEqual(['push', 'whatsapp']);
      expect(events.emitEvent.mock.calls[0][0]).toMatchObject({
        type: 'booking_created',
        template: 'booking_created',
        userId: 'u-cust',
        relatedBookingId: 'b-1',
      });
    });

    it('rejects a past date', async () => {
      await expect(
        service.create(baseDto({ date: '2020-01-01' }), user('u-cust', 'customer')),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(dataSource.transaction).not.toHaveBeenCalled();
    });

    it('rejects a bad time slot', async () => {
      await expect(
        service.create(baseDto({ timeSlot: '7pm' }), user('u-cust', 'customer')),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects a slot outside opening hours', async () => {
      await expect(
        service.create(baseDto({ timeSlot: '23:30' }), user('u-cust', 'customer')),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects partySize below 1', async () => {
      await expect(
        service.create(baseDto({ partySize: 0 }), user('u-cust', 'customer')),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('returns 409 when no table fits the party', async () => {
      await expect(
        service.create(baseDto({ partySize: 20 }), user('u-cust', 'customer')),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('returns 409 "That time just got booked" on the unique-index violation', async () => {
      bookings.save.mockRejectedValueOnce({ code: '23505' });
      await expect(service.create(baseDto(), user('u-cust', 'customer'))).rejects.toThrow(
        'That time just got booked',
      );
    });

    it('returns 409 on a driverError-wrapped unique violation too', async () => {
      bookings.save.mockRejectedValueOnce({ driverError: { code: '23505' } });
      await expect(service.create(baseDto(), user('u-cust', 'customer'))).rejects.toThrow(
        'That time just got booked',
      );
    });

    it('does not double-book a table already held for the slot', async () => {
      bookings.find.mockResolvedValue([
        { tableId: 't-2', status: 'confirmed' } as Booking,
        { tableId: 't-4', status: 'pending' } as Booking,
      ]);
      const saved = await service.create(baseDto(), user('u-cust', 'customer'));
      expect(saved.tableId).toBe('t-8');
    });

    it('driver role books with_driver for the guest, driverId = the driver', async () => {
      const saved = await service.create(
        baseDto({ bookingChannel: 'with_driver', guestName: 'Asha', guestPhone: '9811000000' }),
        user('u-driver', 'driver'),
      );
      expect(saved.bookingChannel).toBe('with_driver');
      expect(saved.driverId).toBe('u-driver');
      expect(saved.guestName).toBe('Asha');
    });

    it('driver booking without guest details is rejected', async () => {
      await expect(
        service.create(baseDto({ bookingChannel: 'with_driver' }), user('u-driver', 'driver')),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('company booking needs companyId + guest details', async () => {
      await expect(
        service.create(
          baseDto({ bookingChannel: 'company', guestName: 'Asha', guestPhone: '9811000000' }),
          user('u-comp', 'company'),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      const saved = await service.create(
        baseDto({
          bookingChannel: 'company',
          companyId: '00000000-0000-0000-0000-000000000001',
          guestName: 'Asha',
          guestPhone: '9811000000',
        }),
        user('u-comp', 'company'),
      );
      expect(saved.bookingChannel).toBe('company');
    });

    it('a customer cannot book on the with_driver channel', async () => {
      await expect(
        service.create(
          baseDto({ bookingChannel: 'with_driver', guestName: 'Asha', guestPhone: '9811000000' }),
          user('u-cust', 'customer'),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('404s on an unknown restaurant', async () => {
      restaurants.findOne.mockResolvedValue(null);
      await expect(service.create(baseDto(), user('u-cust', 'customer'))).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('getAvailability', () => {
    it('lists slots with free-table counts; a booking only blocks its own slot', async () => {
      bookings.find.mockResolvedValue([
        { tableId: 't-2', timeSlot: '19:00', status: 'confirmed' } as Booking,
      ]);
      const result = await service.getAvailability('r-moets', FUTURE_DATE);
      expect(result.totalTables).toBe(4);
      expect(result.largeGroupThreshold).toBe(8);
      const slot19 = result.slots.find((s) => s.timeSlot === '19:00');
      const slot20 = result.slots.find((s) => s.timeSlot === '20:00');
      expect(slot19).toEqual({ timeSlot: '19:00', freeTables: 3, available: true });
      expect(slot20).toEqual({ timeSlot: '20:00', freeTables: 4, available: true });
      expect(result.slots[0].timeSlot).toBe('12:00');
      expect(result.slots[result.slots.length - 1].timeSlot).toBe('22:00');
    });

    it('a slot with no free tables is unavailable', async () => {
      bookings.find.mockResolvedValue([
        { tableId: 't-2', timeSlot: '19:00', status: 'confirmed' } as Booking,
        { tableId: 't-4', timeSlot: '19:00', status: 'pending' } as Booking,
        { tableId: 't-8', timeSlot: '19:00', status: 'confirmed' } as Booking,
        { tableId: 't-12', timeSlot: '19:00', status: 'confirmed' } as Booking,
      ]);
      const result = await service.getAvailability('r-moets', FUTURE_DATE);
      expect(result.slots.find((s) => s.timeSlot === '19:00')).toEqual({
        timeSlot: '19:00',
        freeTables: 0,
        available: false,
      });
    });

    it('rejects a past date', async () => {
      await expect(service.getAvailability('r-moets', '2020-01-01')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });

  describe('status transitions', () => {
    const pendingBooking = {
      id: 'b-1',
      customerId: 'u-cust',
      restaurantId: 'r-moets',
      status: 'pending',
    } as Booking;
    const confirmedBooking = { ...pendingBooking, status: 'confirmed' } as Booking;

    it('confirm moves pending -> confirmed and notifies', async () => {
      bookings.findOne.mockResolvedValue({ ...pendingBooking });
      const saved = await service.confirm('b-1', user('u-rest-admin', 'restaurant_admin'));
      expect(saved.status).toBe('confirmed');
      expect(events.emitEvent).toHaveBeenCalledTimes(2);
      expect(events.emitEvent.mock.calls[0][0].template).toBe('booking_confirmed');
    });

    it('confirm on a confirmed booking is a conflict', async () => {
      bookings.findOne.mockResolvedValue({ ...confirmedBooking });
      await expect(
        service.confirm('b-1', user('u-rest-admin', 'restaurant_admin')),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('a restaurant admin cannot confirm another restaurant booking', async () => {
      bookings.findOne.mockResolvedValue({ ...pendingBooking });
      await expect(
        service.confirm('b-1', user('u-other', 'restaurant_admin')),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('the customer who made the booking can cancel it', async () => {
      bookings.findOne.mockResolvedValue({ ...confirmedBooking });
      const saved = await service.cancel('b-1', user('u-cust', 'customer'), 'Plans changed');
      expect(saved.status).toBe('cancelled');
      expect(events.emitEvent.mock.calls[0][0].template).toBe('booking_cancelled');
    });

    it('another customer cannot cancel it', async () => {
      bookings.findOne.mockResolvedValue({ ...confirmedBooking });
      await expect(
        service.cancel('b-1', user('u-stranger', 'customer'), 'x'),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('a cancelled booking cannot be cancelled again', async () => {
      bookings.findOne.mockResolvedValue({ ...confirmedBooking, status: 'cancelled' });
      await expect(service.cancel('b-1', user('u-cust', 'customer'), 'x')).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('no-show moves confirmed -> no-show; complete moves confirmed -> completed', async () => {
      bookings.findOne.mockResolvedValue({ ...confirmedBooking });
      expect((await service.noShow('b-1', user('u-rest-admin', 'restaurant_admin'))).status).toBe(
        'no-show',
      );
      bookings.findOne.mockResolvedValue({ ...confirmedBooking });
      expect((await service.complete('b-1', user('u-rest-admin', 'restaurant_admin'))).status).toBe(
        'completed',
      );
    });

    it('no-show on a pending booking is a conflict', async () => {
      bookings.findOne.mockResolvedValue({ ...pendingBooking });
      await expect(
        service.noShow('b-1', user('u-rest-admin', 'restaurant_admin')),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('404s on an unknown booking', async () => {
      bookings.findOne.mockResolvedValue(null);
      await expect(
        service.confirm('nope', user('u-rest-admin', 'restaurant_admin')),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('lists', () => {
    it('listMine returns the caller bookings', async () => {
      bookings.find.mockResolvedValue([{ id: 'b-1' } as Booking]);
      const result = await service.listMine('u-cust');
      expect(bookings.find).toHaveBeenCalledWith({
        where: { customerId: 'u-cust' },
        order: { createdAt: 'DESC' },
      });
      expect(result).toHaveLength(1);
    });

    it('listForRestaurant forbids another restaurant admin, allows super admin', async () => {
      await expect(
        service.listForRestaurant('r-moets', user('u-other', 'restaurant_admin')),
      ).rejects.toBeInstanceOf(ForbiddenException);
      bookings.find.mockResolvedValue([]);
      await service.listForRestaurant('r-moets', user('u-super', 'super_admin'));
      expect(bookings.find).toHaveBeenCalledWith({
        where: { restaurantId: 'r-moets' },
        order: { date: 'ASC', timeSlot: 'ASC' },
      });
    });
  });
});
