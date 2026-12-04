import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Driver } from '../../database/entities/driver.entity';
import { DriverGuideBooking } from '../../database/entities/driver-guide-booking.entity';
import { Guide } from '../../database/entities/guide.entity';
import { TripSosEvent } from '../../database/entities/trip-sos-event.entity';
import type { CommissionsService } from '../commissions/commissions.service';
import { todayUtc, TripsService } from './trips.service';

type MockRepo = {
  find: jest.Mock;
  findOne: jest.Mock;
  findAndCount: jest.Mock;
  save: jest.Mock;
  create: jest.Mock;
  average: jest.Mock;
};

function mockRepo(): MockRepo {
  return {
    find: jest.fn(),
    findOne: jest.fn(),
    findAndCount: jest.fn(),
    save: jest.fn((entity: unknown) => Promise.resolve(entity)),
    create: jest.fn((values: unknown) => values),
    average: jest.fn(),
  } as unknown as MockRepo;
}

function driverProfile(overrides: Partial<Driver> = {}): Driver {
  return {
    id: 'd-1',
    userId: 'u-driver',
    name: 'Test Driver',
    licenceExpiry: '2030-01-01',
    insuranceExpiry: '2030-01-01',
    idVerified: true,
    backgroundCheck: 'yes',
    rating: '4.50',
    tripsCompleted: 3,
    cancelsCount: 0,
    status: 'active',
    ...overrides,
  } as Driver;
}

function guideProfile(overrides: Partial<Guide> = {}): Guide {
  return {
    id: 'g-1',
    userId: 'u-guide',
    name: 'Test Guide',
    idVerified: true,
    backgroundCheck: 'pending',
    rating: '5.00',
    tripsCompleted: 1,
    cancelsCount: 0,
    status: 'active',
    ...overrides,
  } as Guide;
}

function trip(overrides: Partial<DriverGuideBooking> = {}): DriverGuideBooking {
  return {
    id: 'trip-1',
    customerId: 'u-cust',
    driverId: 'd-1',
    guideId: undefined,
    type: 'driver',
    date: '2027-01-15',
    timeSlot: '10:00',
    pickupPoint: 'Connaught Place',
    dropPoint: 'IGI Airport',
    price: 1000,
    status: 'pending',
    ...overrides,
  } as DriverGuideBooking;
}

/** 2026-12-04 02:00 UTC = 2026-12-03 21:00 EST — the UTC/EST boundary the Phase 5 bug hit. */
const UTC_MORNING = new Date('2026-12-04T02:00:00Z');

describe('TripsService', () => {
  let trips: MockRepo;
  let drivers: MockRepo;
  let guides: MockRepo;
  let reviews: MockRepo;
  let locations: MockRepo;
  let sosEvents: MockRepo;
  let commissions: jest.Mocked<Pick<CommissionsService, 'createForTrip'>>;
  let bookings: { create: jest.Mock };
  let hotelBookings: { create: jest.Mock };
  let events: { emitEvent: jest.Mock };
  let service: TripsService;

  beforeEach(() => {
    trips = mockRepo();
    drivers = mockRepo();
    guides = mockRepo();
    reviews = mockRepo();
    locations = mockRepo();
    sosEvents = mockRepo();
    commissions = { createForTrip: jest.fn() };
    bookings = { create: jest.fn() };
    hotelBookings = { create: jest.fn() };
    events = { emitEvent: jest.fn() };
    service = new TripsService(
      trips as never,
      drivers as never,
      guides as never,
      reviews as never,
      locations as never,
      sosEvents as never,
      commissions as never,
      bookings as never,
      hotelBookings as never,
      events as never,
    );
  });

  describe('todayUtc', () => {
    it('uses UTC getters — 02:00 UTC is still Dec 4 even though it is Dec 3 in EST', () => {
      expect(todayUtc(UTC_MORNING)).toBe('2026-12-04');
    });
  });

  describe('createTrip', () => {
    const customer = { sub: 'u-cust', role: 'customer' };

    it('creates a driver trip for a verified, insured, active driver', async () => {
      drivers.findOne.mockResolvedValue(driverProfile());
      const created = await service.createTrip(
        {
          type: 'driver',
          driverId: 'd-1',
          date: '2027-01-15',
          timeSlot: '10:00',
          pickupPoint: 'Connaught Place',
          dropPoint: 'IGI Airport',
          price: 1000,
        },
        customer,
        UTC_MORNING,
      );
      expect(created).toMatchObject({ type: 'driver', status: 'pending', price: 1000 });
    });

    it('derives the price from the profile rate when the app sends none (merge fix)', async () => {
      drivers.findOne.mockResolvedValue(driverProfile({ rate: 750 }));
      const created = await service.createTrip(
        {
          type: 'driver',
          driverId: 'd-1',
          date: '2027-01-15',
          pickupPoint: 'Connaught Place',
          dropPoint: 'IGI Airport',
        },
        customer,
        UTC_MORNING,
      );
      expect(created).toMatchObject({ price: 750 });
    });

    it('400s when neither the trip nor the profile has a price (merge fix)', async () => {
      drivers.findOne.mockResolvedValue(driverProfile({ rate: undefined }));
      await expect(
        service.createTrip(
          {
            type: 'driver',
            driverId: 'd-1',
            date: '2027-01-15',
            pickupPoint: 'Connaught Place',
            dropPoint: 'IGI Airport',
          },
          customer,
          UTC_MORNING,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('stores the book-for-guest name and phone on the trip (merge fix)', async () => {
      drivers.findOne.mockResolvedValue(driverProfile());
      const created = await service.createTrip(
        {
          type: 'driver',
          driverId: 'd-1',
          date: '2027-01-15',
          pickupPoint: 'Connaught Place',
          dropPoint: 'IGI Airport',
          price: 1000,
          guestName: 'Guest One',
          guestPhone: '+919876543210',
        },
        customer,
        UTC_MORNING,
      );
      expect(created).toMatchObject({ guestName: 'Guest One', guestPhone: '+919876543210' });
    });

    it('accepts a date that is today in UTC even when it is yesterday in EST', async () => {
      drivers.findOne.mockResolvedValue(driverProfile());
      const created = await service.createTrip(
        {
          type: 'driver',
          driverId: 'd-1',
          date: '2026-12-04',
          pickupPoint: 'CP',
          dropPoint: 'Airport',
          price: 500,
        },
        customer,
        UTC_MORNING,
      );
      expect(created.date).toBe('2026-12-04');
    });

    it('rejects a date that is past in UTC', async () => {
      drivers.findOne.mockResolvedValue(driverProfile());
      await expect(
        service.createTrip(
          {
            type: 'driver',
            driverId: 'd-1',
            date: '2026-12-03',
            pickupPoint: 'CP',
            dropPoint: 'Airport',
            price: 500,
          },
          customer,
          UTC_MORNING,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('blocks a trip when the driver is not verified', async () => {
      drivers.findOne.mockResolvedValue(driverProfile({ idVerified: false }));
      await expect(
        service.createTrip(
          {
            type: 'driver',
            driverId: 'd-1',
            date: '2027-01-15',
            pickupPoint: 'CP',
            dropPoint: 'Airport',
            price: 1000,
          },
          customer,
          UTC_MORNING,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('blocks a trip when the driver is suspended', async () => {
      drivers.findOne.mockResolvedValue(driverProfile({ status: 'suspended' }));
      await expect(
        service.createTrip(
          {
            type: 'driver',
            driverId: 'd-1',
            date: '2027-01-15',
            pickupPoint: 'CP',
            dropPoint: 'Airport',
            price: 1000,
          },
          customer,
          UTC_MORNING,
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('BLOCKS a trip when insurance has lapsed', async () => {
      drivers.findOne.mockResolvedValue(driverProfile({ insuranceExpiry: '2026-12-03' }));
      await expect(
        service.createTrip(
          {
            type: 'driver',
            driverId: 'd-1',
            date: '2027-01-15',
            pickupPoint: 'CP',
            dropPoint: 'Airport',
            price: 1000,
          },
          customer,
          UTC_MORNING,
        ),
      ).rejects.toThrow('insurance has lapsed');
    });

    it('BLOCKS a trip when no insurance expiry was ever recorded', async () => {
      drivers.findOne.mockResolvedValue(driverProfile({ insuranceExpiry: undefined }));
      await expect(
        service.createTrip(
          {
            type: 'driver',
            driverId: 'd-1',
            date: '2027-01-15',
            pickupPoint: 'CP',
            dropPoint: 'Airport',
            price: 1000,
          },
          customer,
          UTC_MORNING,
        ),
      ).rejects.toThrow('insurance has lapsed');
    });

    it('allows a trip on the insurance expiry day itself', async () => {
      drivers.findOne.mockResolvedValue(driverProfile({ insuranceExpiry: '2026-12-04' }));
      const created = await service.createTrip(
        {
          type: 'driver',
          driverId: 'd-1',
          date: '2026-12-04',
          pickupPoint: 'CP',
          dropPoint: 'Airport',
          price: 500,
        },
        customer,
        UTC_MORNING,
      );
      expect(created.status).toBe('pending');
    });

    it('a guide trip needs area + duration, and needs no insurance', async () => {
      guides.findOne.mockResolvedValue(guideProfile());
      await expect(
        service.createTrip(
          { type: 'guide', guideId: 'g-1', date: '2027-01-15', price: 1500 },
          customer,
          UTC_MORNING,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      const created = await service.createTrip(
        {
          type: 'guide',
          guideId: 'g-1',
          date: '2027-01-15',
          area: 'Old Delhi',
          durationMinutes: 180,
          price: 1500,
        },
        customer,
        UTC_MORNING,
      );
      expect(created).toMatchObject({ type: 'guide', status: 'pending' });
    });

    it('404s on an unknown driver', async () => {
      drivers.findOne.mockResolvedValue(null);
      await expect(
        service.createTrip(
          {
            type: 'driver',
            driverId: 'nope',
            date: '2027-01-15',
            pickupPoint: 'CP',
            dropPoint: 'Airport',
            price: 1000,
          },
          customer,
          UTC_MORNING,
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('status machine', () => {
    const driverUser = { sub: 'u-driver', role: 'driver' };

    it('pending -> assigned -> en_route -> arrived -> completed', async () => {
      const t = trip({ status: 'pending' });
      trips.findOne.mockResolvedValue(t);
      drivers.findOne.mockResolvedValue(driverProfile());
      expect((await service.updateStatus('trip-1', 'assigned', driverUser)).status).toBe(
        'assigned',
      );
      t.status = 'assigned';
      expect((await service.updateStatus('trip-1', 'en_route', driverUser)).status).toBe(
        'en_route',
      );
      t.status = 'en_route';
      expect((await service.updateStatus('trip-1', 'arrived', driverUser)).status).toBe('arrived');
    });

    it('pending -> completed is rejected', async () => {
      trips.findOne.mockResolvedValue(trip({ status: 'pending' }));
      drivers.findOne.mockResolvedValue(driverProfile());
      await expect(service.updateStatus('trip-1', 'completed', driverUser)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('a customer cannot move the trip along', async () => {
      trips.findOne.mockResolvedValue(trip({ status: 'pending' }));
      drivers.findOne.mockResolvedValue(driverProfile());
      await expect(
        service.updateStatus('trip-1', 'assigned', { sub: 'u-cust', role: 'customer' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('cancelling via the status endpoint still counts and notifies (no bypass)', async () => {
      const t = trip({ status: 'assigned' });
      trips.findOne.mockResolvedValue(t);
      const profile = driverProfile({ cancelsCount: 0 });
      drivers.findOne.mockResolvedValue(profile);
      const cancelled = await service.updateStatus('trip-1', 'cancelled', {
        sub: 'u-driver',
        role: 'driver',
      });
      expect(cancelled.status).toBe('cancelled');
      expect(cancelled.cancelledBy).toBe('driver');
      expect(profile.cancelsCount).toBe(1);
      expect(events.emitEvent).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'trip_cancelled', userId: 'u-cust' }),
      );
    });

    it('completing a trip creates the Model A commission on the fee and counts the trip', async () => {
      const t = trip({ status: 'arrived', price: 1000 });
      trips.findOne.mockResolvedValue(t);
      const profile = driverProfile({ tripsCompleted: 3 });
      drivers.findOne.mockResolvedValue(profile);
      commissions.createForTrip.mockResolvedValue({
        commissionDue: 100,
      } as never);
      const completed = await service.updateStatus('trip-1', 'completed', driverUser);
      expect(completed.status).toBe('completed');
      expect(commissions.createForTrip).toHaveBeenCalledWith({
        tripId: 'trip-1',
        driverId: 'u-driver',
        guideId: undefined,
        fee: 1000,
      });
      expect(t.commissionAmount).toBe(100);
      expect(profile.tripsCompleted).toBe(4);
    });
  });

  describe('cancel', () => {
    it('a driver cancel counts against the profile and tells the customer at once', async () => {
      const t = trip({ status: 'assigned' });
      trips.findOne.mockResolvedValue(t);
      const profile = driverProfile({ cancelsCount: 2 });
      drivers.findOne.mockResolvedValue(profile);
      const cancelled = await service.cancelTrip(
        'trip-1',
        { reason: 'Car broke down' },
        { sub: 'u-driver', role: 'driver' },
      );
      expect(cancelled.status).toBe('cancelled');
      expect(cancelled.cancelledBy).toBe('driver');
      expect(profile.cancelsCount).toBe(3);
      expect(events.emitEvent).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'trip_cancelled', userId: 'u-cust' }),
      );
    });

    it('a customer cancel notifies the driver and does not count against them', async () => {
      const t = trip({ status: 'pending' });
      trips.findOne.mockResolvedValue(t);
      const profile = driverProfile({ cancelsCount: 0 });
      drivers.findOne.mockResolvedValue(profile);
      const cancelled = await service.cancelTrip('trip-1', {}, { sub: 'u-cust', role: 'customer' });
      expect(cancelled.status).toBe('cancelled');
      expect(profile.cancelsCount).toBe(0);
      expect(events.emitEvent).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'trip_cancelled_by_customer', userId: 'u-driver' }),
      );
    });

    it('a completed trip cannot be cancelled', async () => {
      trips.findOne.mockResolvedValue(trip({ status: 'completed' }));
      await expect(
        service.cancelTrip('trip-1', {}, { sub: 'u-cust', role: 'customer' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('live location', () => {
    const driverUser = { sub: 'u-driver', role: 'driver' };

    it('shares a point during a live trip when consent is given', async () => {
      trips.findOne.mockResolvedValue(trip({ status: 'en_route' }));
      drivers.findOne.mockResolvedValue(driverProfile());
      const point = await service.shareLocation(
        'trip-1',
        { lat: 28.6139, lng: 77.209, consent: true },
        driverUser,
      );
      expect(point.lat).toBe('28.6139000');
      expect(locations.create).toHaveBeenCalledWith(expect.objectContaining({ tripId: 'trip-1' }));
    });

    it('refuses without consent', async () => {
      trips.findOne.mockResolvedValue(trip({ status: 'en_route' }));
      await expect(
        service.shareLocation('trip-1', { lat: 28.6, lng: 77.2, consent: false }, driverUser),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('refuses while the trip is still pending', async () => {
      trips.findOne.mockResolvedValue(trip({ status: 'pending' }));
      await expect(
        service.shareLocation('trip-1', { lat: 28.6, lng: 77.2, consent: true }, driverUser),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('the customer reads the latest point; 404 when nothing was shared', async () => {
      trips.findOne.mockResolvedValue(trip({ status: 'en_route' }));
      locations.find.mockResolvedValue([
        { lat: '28.6139000', lng: '77.2090000', recordedAt: new Date('2027-01-15T10:05:00Z') },
      ]);
      const latest = await service.latestLocation('trip-1', { sub: 'u-cust', role: 'customer' });
      expect(latest.lat).toBe('28.6139000');

      locations.find.mockResolvedValue([]);
      await expect(
        service.latestLocation('trip-1', { sub: 'u-cust', role: 'customer' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('SOS', () => {
    it('records the SOS and emits it on the bus to the driver', async () => {
      trips.findOne.mockResolvedValue(trip({ status: 'en_route' }));
      drivers.findOne.mockResolvedValue(driverProfile());
      const raised = await service.raiseSos(
        'trip-1',
        { lat: 28.6, lng: 77.2 },
        { sub: 'u-cust', role: 'customer' },
      );
      expect(raised).toMatchObject({ tripId: 'trip-1', raisedBy: 'u-cust', status: 'raised' });
      expect(events.emitEvent).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'trip_sos', userId: 'u-driver' }),
      );
    });

    it('refuses SOS on a completed trip', async () => {
      trips.findOne.mockResolvedValue(trip({ status: 'completed' }));
      await expect(
        service.raiseSos('trip-1', {}, { sub: 'u-cust', role: 'customer' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('super admin resolves an SOS; resolving twice is a conflict', async () => {
      const sos = { id: 'sos-1', tripId: 'trip-1', status: 'raised' } as TripSosEvent;
      sosEvents.findOne.mockResolvedValue(sos);
      const resolved = await service.resolveSos('trip-1', 'sos-1');
      expect(resolved.status).toBe('resolved');
      expect(resolved.resolvedAt).toBeInstanceOf(Date);
      sosEvents.findOne.mockResolvedValue({ ...sos, status: 'resolved' });
      await expect(service.resolveSos('trip-1', 'sos-1')).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('rateTrip', () => {
    it('customer rates the driver after a completed trip; profile rating refreshes', async () => {
      trips.findOne.mockResolvedValue(trip({ status: 'completed' }));
      drivers.findOne.mockResolvedValue(driverProfile({ rating: '4.50' }));
      reviews.average.mockResolvedValue(4.75);
      const review = await service.rateTrip(
        'trip-1',
        { rating: 5, text: 'Great drive' },
        { sub: 'u-cust', role: 'customer' },
      );
      expect(review).toMatchObject({
        customerId: 'u-cust',
        driverId: 'd-1',
        tripId: 'trip-1',
        rating: 5,
      });
      expect(reviews.average).toHaveBeenCalledWith('rating', { driverId: 'd-1' });
      expect(drivers.save).toHaveBeenCalledWith(expect.objectContaining({ rating: '4.75' }));
    });

    it('a second rating of the same trip is a conflict (merge fix)', async () => {
      trips.findOne.mockResolvedValue(trip({ status: 'completed' }));
      reviews.findOne.mockResolvedValue({ id: 'r-1', tripId: 'trip-1' });
      await expect(
        service.rateTrip('trip-1', { rating: 4 }, { sub: 'u-cust', role: 'customer' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('cannot rate before the trip is completed', async () => {
      trips.findOne.mockResolvedValue(trip({ status: 'arrived' }));
      await expect(
        service.rateTrip('trip-1', { rating: 5 }, { sub: 'u-cust', role: 'customer' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('only the trip customer can rate it', async () => {
      trips.findOne.mockResolvedValue(trip({ status: 'completed' }));
      await expect(
        service.rateTrip('trip-1', { rating: 5 }, { sub: 'u-other', role: 'customer' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('listTrips', () => {
    it('a customer sees only their own trips', async () => {
      trips.findAndCount.mockResolvedValue([[], 0]);
      await service.listTrips({}, { sub: 'u-cust', role: 'customer' });
      expect(trips.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({ where: { customerId: 'u-cust' } }),
      );
    });

    it('a driver sees trips for their own profile id', async () => {
      drivers.find.mockResolvedValue([driverProfile()]);
      trips.findAndCount.mockResolvedValue([[], 0]);
      await service.listTrips({}, { sub: 'u-driver', role: 'driver' });
      expect(trips.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({ where: { driverId: ['d-1'] } }),
      );
    });

    it('super admin lists with filters', async () => {
      trips.findAndCount.mockResolvedValue([[], 0]);
      await service.listTrips({ status: 'completed' }, { sub: 'u-super', role: 'super_admin' });
      expect(trips.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({ where: { status: 'completed' } }),
      );
    });
  });

  describe('book for guest', () => {
    it('restaurant booking delegates to the bookings service', async () => {
      bookings.create.mockResolvedValue({ id: 'b-1' });
      const dto = { restaurantId: 'r-1' } as never;
      await service.bookRestaurantForGuest(dto, { sub: 'u-driver', role: 'driver' });
      expect(bookings.create).toHaveBeenCalledWith(dto, { sub: 'u-driver', role: 'driver' });
    });

    it('hotel booking delegates to the hotel-bookings service with the channel + guide id', async () => {
      hotelBookings.create.mockResolvedValue({ booking: { id: 'hb-1' } });
      guides.findOne.mockResolvedValue(guideProfile());
      const dto = { hotelId: 'h-1' } as never;
      await service.bookHotelForGuest(dto, { sub: 'u-guide', role: 'guide' });
      expect(hotelBookings.create).toHaveBeenCalledWith(
        dto,
        { sub: 'u-guide', role: 'guide' },
        { channel: 'with_guide', driverId: undefined, guideId: 'g-1' },
      );
    });
  });

  describe('getTrip', () => {
    it('a stranger cannot open someone else trip', async () => {
      trips.findOne.mockResolvedValue(trip());
      drivers.findOne.mockResolvedValue(driverProfile());
      await expect(
        service.getTrip('trip-1', { sub: 'u-stranger', role: 'customer' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('enriches the trip with the driver name for the app (merge fix)', async () => {
      trips.findOne.mockResolvedValue(trip());
      drivers.findOne.mockResolvedValue(driverProfile());
      const got = await service.getTrip('trip-1', { sub: 'u-cust', role: 'customer' });
      expect(got.driverName).toBe('Test Driver');
    });
  });
});
