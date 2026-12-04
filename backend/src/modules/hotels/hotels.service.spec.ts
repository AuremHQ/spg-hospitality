import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Hotel } from '../../database/entities/hotel.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import { HotelsService, hasAmenity } from './hotels.service';
import type { CreateHotelDto } from './dto/create-hotel.dto';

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

function hotel(overrides: Partial<Hotel> = {}): Hotel {
  return {
    id: 'h-1',
    name: 'Placeholder Hotel — Connaught Place',
    address: 'Connaught Place, New Delhi 110001',
    starRating: 4,
    checkInTime: '14:00',
    checkOutTime: '11:00',
    amenities: { wifi: true, pool: false },
    policies: { cancellation: { freeUntilDaysBefore: 2 } },
    photos: [],
    status: 'approved',
    adminUserId: 'u-hotel-admin',
    ...overrides,
  } as Hotel;
}

describe('hasAmenity', () => {
  it('matches object flags and name lists', () => {
    expect(hasAmenity({ wifi: true, pool: false }, 'wifi')).toBe(true);
    expect(hasAmenity({ wifi: true }, 'pool')).toBe(false);
    expect(hasAmenity(['wifi', 'pool'], 'pool')).toBe(true);
    expect(hasAmenity([], 'wifi')).toBe(false);
    expect(hasAmenity(null, 'wifi')).toBe(false);
  });
});

describe('HotelsService', () => {
  let hotels: MockRepo;
  let rooms: MockRepo;
  let availability: MockRepo;
  let events: { emitEvent: jest.Mock };
  let service: HotelsService;

  beforeEach(() => {
    hotels = mockRepo();
    rooms = mockRepo();
    availability = mockRepo();
    events = { emitEvent: jest.fn() };
    service = new HotelsService(
      hotels as never,
      rooms as never,
      availability as never,
      events as never,
    );
    hotels.find.mockResolvedValue([
      hotel(),
      hotel({ id: 'h-2', name: 'B Hotel', address: 'Karol Bagh, New Delhi 110005', starRating: 3 }),
    ]);
    rooms.find.mockResolvedValue([]);
    availability.find.mockResolvedValue([]);
  });

  describe('listHotels', () => {
    it('lists approved hotels with {items, meta}', async () => {
      const result = await service.listHotels({});
      expect(result.items).toHaveLength(2);
      expect(result.meta).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
      expect(hotels.find).toHaveBeenCalledWith({ where: { status: 'approved' } });
    });

    it('filters by name/area, star rating and amenity', async () => {
      const byName = await service.listHotels({ q: 'connaught' });
      expect(byName.items).toHaveLength(1);
      const byStars = await service.listHotels({ minStars: 4 });
      expect(byStars.items).toHaveLength(1);
      const byAmenity = await service.listHotels({ amenity: 'wifi' });
      expect(byAmenity.items).toHaveLength(2);
      const byMissingAmenity = await service.listHotels({ amenity: 'pool' });
      expect(byMissingAmenity.items).toHaveLength(0);
    });

    it('sorts by rating by default, name or cheapest price on request', async () => {
      rooms.find.mockResolvedValue([
        { id: 'r-1', hotelId: 'h-1', pricePerNight: 8000 },
        { id: 'r-2', hotelId: 'h-2', pricePerNight: 3000 },
      ]);
      const byPrice = await service.listHotels({ sort: 'price' });
      expect(byPrice.items[0].id).toBe('h-2');
      expect(byPrice.items[0].minPricePerNight).toBe(3000);
      const byName = await service.listHotels({ sort: 'name' });
      expect(byName.items[0].name).toBe('B Hotel');
    });
  });

  describe('getHotelDetail', () => {
    it('returns the hotel with rooms and per-date availability', async () => {
      hotels.findOne.mockResolvedValue(hotel());
      rooms.find.mockResolvedValue([
        { id: 'r-1', hotelId: 'h-1', roomType: 'Deluxe', pricePerNight: 5000, maxGuests: 2 },
      ]);
      availability.find.mockResolvedValue([
        { roomId: 'r-1', date: '2027-02-01', roomsFree: 3, priceForDate: 6000 },
      ]);
      const detail = await service.getHotelDetail('h-1', '2027-02-01', '2027-02-03');
      expect(detail.rooms[0].availability).toEqual([
        { date: '2027-02-01', roomsFree: 3, priceForDate: 6000 },
        { date: '2027-02-02', roomsFree: 0, priceForDate: null },
      ]);
      expect(detail.cancellationPolicy).toEqual({
        freeUntilDaysBefore: 2,
        partialRefundPercent: undefined,
        noRefundAfterDaysBefore: undefined,
      });
    });

    it('404s on an unknown hotel', async () => {
      hotels.findOne.mockResolvedValue(null);
      await expect(service.getHotelDetail('h-nope')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('hides a pending hotel from strangers but shows it to its own admin', async () => {
      hotels.findOne.mockResolvedValue(hotel({ status: 'pending' }));
      await expect(service.getHotelDetail('h-1')).rejects.toBeInstanceOf(NotFoundException);
      await expect(
        service.getHotelDetail('h-1', undefined, undefined, user('u-hotel-admin', 'hotel_admin')),
      ).resolves.toMatchObject({ status: 'pending' });
      await expect(
        service.getHotelDetail('h-1', undefined, undefined, user('u-super', 'super_admin')),
      ).resolves.toMatchObject({ status: 'pending' });
    });

    it('rejects a half-given date range', async () => {
      hotels.findOne.mockResolvedValue(hotel());
      await expect(service.getHotelDetail('h-1', '2027-02-01')).rejects.toThrow(
        'checkIn and checkOut must both be YYYY-MM-DD',
      );
    });
  });

  describe('create', () => {
    const dto: CreateHotelDto = { name: 'New Hotel', address: 'Delhi' };

    it('creates a pending listing owned by the caller', async () => {
      hotels.findOne.mockResolvedValue(null);
      const saved = await service.create(dto, user('u-admin', 'hotel_admin'));
      expect(saved.status).toBe('pending');
      expect(saved.adminUserId).toBe('u-admin');
    });

    it('refuses a second listing for the same admin', async () => {
      hotels.findOne.mockResolvedValue(hotel());
      await expect(
        service.create(dto, user('u-hotel-admin', 'hotel_admin')),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('update', () => {
    it('lets the own admin edit, but not another hotel’s admin', async () => {
      hotels.findOne.mockResolvedValue(hotel());
      const saved = await service.update(
        'h-1',
        { starRating: 5 },
        user('u-hotel-admin', 'hotel_admin'),
      );
      expect(saved.starRating).toBe(5);
      await expect(
        service.update('h-1', { starRating: 5 }, user('u-other', 'hotel_admin')),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('approve / reject', () => {
    it('approves a pending listing and notifies the hotel admin', async () => {
      hotels.findOne.mockResolvedValue(hotel({ status: 'pending' }));
      const saved = await service.approve('h-1');
      expect(saved.status).toBe('approved');
      expect(events.emitEvent).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'listing_approved', userId: 'u-hotel-admin' }),
      );
    });

    it('rejects a listing', async () => {
      hotels.findOne.mockResolvedValue(hotel({ status: 'pending' }));
      const saved = await service.reject('h-1', 'No licence on file');
      expect(saved.status).toBe('rejected');
    });
  });

  describe('listHotels search filters (merge fix, Phase 5)', () => {
    const roomsFor = () => [
      { id: 'r-1', hotelId: 'h-1', maxGuests: 2 },
      { id: 'r-2', hotelId: 'h-2', maxGuests: 4 },
    ];

    it('treats city as an alias of area', async () => {
      const result = await service.listHotels({ city: 'karol' });
      expect(result.items.map((h) => h.id)).toEqual(['h-2']);
    });

    it('keeps only hotels with a room fitting the party', async () => {
      rooms.find.mockResolvedValue(roomsFor());
      const result = await service.listHotels({ guests: 3 });
      expect(result.items.map((h) => h.id)).toEqual(['h-2']);
    });

    it('keeps only hotels with a free room on every searched night', async () => {
      rooms.find.mockResolvedValue(roomsFor());
      availability.find.mockResolvedValue([
        { roomId: 'r-1', date: '2027-02-01', roomsFree: 2 },
        { roomId: 'r-1', date: '2027-02-02', roomsFree: 2 },
        { roomId: 'r-2', date: '2027-02-01', roomsFree: 2 },
      ]);
      const result = await service.listHotels({
        checkIn: '2027-02-01',
        checkOut: '2027-02-03',
      });
      expect(result.items.map((h) => h.id)).toEqual(['h-1']);
    });

    it('rejects a half-given date range', async () => {
      await expect(service.listHotels({ checkIn: '2027-02-01' })).rejects.toThrow(
        'checkIn and checkOut must both be YYYY-MM-DD',
      );
    });
  });
});
