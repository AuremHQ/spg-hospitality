import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Hotel } from '../../database/entities/hotel.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import { HotelsService } from './hotels.service';
import { RoomsService } from './rooms.service';
import type { CreateRoomDto } from './dto/room.dto';

type MockRepo = {
  find: jest.Mock;
  findOne: jest.Mock;
  save: jest.Mock;
  create: jest.Mock;
  remove: jest.Mock;
};

function mockRepo(): MockRepo {
  return {
    find: jest.fn(),
    findOne: jest.fn(),
    save: jest.fn((entity: unknown) => Promise.resolve(entity)),
    create: jest.fn((values: unknown) => values),
    remove: jest.fn((entity: unknown) => Promise.resolve(entity)),
  } as unknown as MockRepo;
}

function user(sub: string, role: string): JwtPayload {
  return { sub, role };
}

const hotelRow = {
  id: 'h-1',
  name: 'Placeholder Hotel — CP',
  status: 'approved',
  adminUserId: 'u-hotel-admin',
} as Hotel;

const roomRow = {
  id: 'r-1',
  hotelId: 'h-1',
  roomType: 'Deluxe',
  maxGuests: 2,
  pricePerNight: 5000,
};

describe('RoomsService', () => {
  let hotels: MockRepo;
  let rooms: MockRepo;
  let availability: MockRepo;
  let hotelBookings: MockRepo;
  let hotelsService: HotelsService;
  let service: RoomsService;

  beforeEach(() => {
    hotels = mockRepo();
    rooms = mockRepo();
    availability = mockRepo();
    hotelBookings = mockRepo();
    hotelsService = { assertHotelAccess: jest.fn() } as unknown as HotelsService;
    service = new RoomsService(
      hotels as never,
      rooms as never,
      availability as never,
      hotelBookings as never,
      hotelsService,
    );
    hotels.findOne.mockResolvedValue(hotelRow);
    rooms.findOne.mockResolvedValue(roomRow);
    rooms.find.mockResolvedValue([roomRow]);
    availability.find.mockResolvedValue([]);
    hotelBookings.find.mockResolvedValue([]);
  });

  describe('listRooms', () => {
    it('lists an approved hotel’s rooms', async () => {
      const result = await service.listRooms('h-1');
      expect(result).toHaveLength(1);
    });

    it('hides a pending hotel from strangers', async () => {
      hotels.findOne.mockResolvedValue({ ...hotelRow, status: 'pending' });
      await expect(service.listRooms('h-1')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('createRoom / updateRoom', () => {
    it('creates a room for the hotel', async () => {
      const dto: CreateRoomDto = { roomType: 'Suite', maxGuests: 4, pricePerNight: 9000 };
      const saved = await service.createRoom('h-1', dto, user('u-hotel-admin', 'hotel_admin'));
      expect(saved.hotelId).toBe('h-1');
      expect(saved.roomType).toBe('Suite');
    });

    it('refuses a write on someone else’s hotel', async () => {
      (hotelsService.assertHotelAccess as jest.Mock).mockImplementation(() => {
        throw new ForbiddenException('This hotel is not yours');
      });
      await expect(
        service.createRoom(
          'h-1',
          { roomType: 'Suite', maxGuests: 4, pricePerNight: 9000 },
          user('u-other', 'hotel_admin'),
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('removeRoom', () => {
    it('refuses to delete a room with an active booking', async () => {
      hotelBookings.find.mockResolvedValue([{ id: 'hb-1', status: 'confirmed' }]);
      await expect(
        service.removeRoom('h-1', 'r-1', user('u-hotel-admin', 'hotel_admin')),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(rooms.remove).not.toHaveBeenCalled();
    });

    it('deletes a room with no active bookings', async () => {
      await service.removeRoom('h-1', 'r-1', user('u-hotel-admin', 'hotel_admin'));
      expect(rooms.remove).toHaveBeenCalled();
    });
  });

  describe('setAvailability', () => {
    it('creates a row for a new date', async () => {
      availability.findOne.mockResolvedValue(null);
      const row = await service.setAvailability(
        'h-1',
        'r-1',
        { date: '2027-02-10', roomsFree: 4, priceForDate: 6000 },
        user('u-hotel-admin', 'hotel_admin'),
      );
      expect(row.roomsFree).toBe(4);
      expect(row.priceForDate).toBe(6000);
    });

    it('updates the row when one already exists for the date', async () => {
      availability.findOne.mockResolvedValue({
        roomId: 'r-1',
        date: '2027-02-10',
        roomsFree: 2,
      });
      const row = await service.setAvailability(
        'h-1',
        'r-1',
        { date: '2027-02-10', roomsFree: 5 },
        user('u-hotel-admin', 'hotel_admin'),
      );
      expect(row.roomsFree).toBe(5);
    });

    it('rejects a past date', async () => {
      await expect(
        service.setAvailability(
          'h-1',
          'r-1',
          { date: '2020-01-01', roomsFree: 1 },
          user('u-hotel-admin', 'hotel_admin'),
        ),
      ).rejects.toThrow('past date');
    });
  });

  describe('getAvailability', () => {
    it('returns rows in the requested range, sorted by date', async () => {
      availability.find.mockResolvedValue([
        { roomId: 'r-1', date: '2027-02-03', roomsFree: 1 },
        { roomId: 'r-1', date: '2027-02-01', roomsFree: 3 },
        { roomId: 'r-1', date: '2027-03-01', roomsFree: 3 },
      ]);
      const rows = await service.getAvailability('h-1', 'r-1', '2027-02-01', '2027-02-28');
      expect(rows.map((r) => r.date)).toEqual(['2027-02-01', '2027-02-03']);
    });
  });

  describe('quoteStay (merge fix, Phase 5)', () => {
    it('prices a stay from per-date prices, else the base price', async () => {
      availability.find.mockResolvedValue([
        { roomId: 'r-1', date: '2027-02-01', roomsFree: 3, priceForDate: 6000 },
        { roomId: 'r-1', date: '2027-02-02', roomsFree: 3, priceForDate: null },
      ]);
      const quote = await service.quoteStay('h-1', 'r-1', '2027-02-01', '2027-02-03', 1);
      expect(quote).toEqual({
        nights: 2,
        ratePerNight: 5000,
        rooms: 1,
        roomTotal: 11000,
        taxes: 0,
        totalPrice: 11000,
      });
    });

    it('matches availability rows whose date came back as a Date (real Postgres)', async () => {
      // node-postgres parses a Postgres `date` column into a JS Date, not
      // the string the entity declares. Before the Item 3 fix this quoted
      // 404 on every date even with rows present.
      availability.find.mockResolvedValue([
        { roomId: 'r-1', date: new Date('2027-02-01T00:00:00.000Z'), roomsFree: 3 },
        { roomId: 'r-1', date: new Date('2027-02-02T00:00:00.000Z'), roomsFree: 3 },
      ]);
      const quote = await service.quoteStay('h-1', 'r-1', '2027-02-01', '2027-02-03', 1);
      expect(quote.totalPrice).toBe(10000);
      expect(quote.nights).toBe(2);
    });

    it('multiplies the stay by the rooms requested', async () => {
      availability.find.mockResolvedValue([
        { roomId: 'r-1', date: '2027-02-01', roomsFree: 3 },
        { roomId: 'r-1', date: '2027-02-02', roomsFree: 3 },
      ]);
      const quote = await service.quoteStay('h-1', 'r-1', '2027-02-01', '2027-02-03', 2);
      expect(quote.totalPrice).toBe(20000);
      expect(quote.roomTotal).toBe(20000);
    });

    it('404s when a night has no availability row', async () => {
      availability.find.mockResolvedValue([{ roomId: 'r-1', date: '2027-02-01', roomsFree: 3 }]);
      await expect(service.quoteStay('h-1', 'r-1', '2027-02-01', '2027-02-03', 1)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('404s when fewer rooms are free than requested', async () => {
      availability.find.mockResolvedValue([
        { roomId: 'r-1', date: '2027-02-01', roomsFree: 1 },
        { roomId: 'r-1', date: '2027-02-02', roomsFree: 0 },
      ]);
      await expect(service.quoteStay('h-1', 'r-1', '2027-02-01', '2027-02-03', 2)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('rejects bad dates and a non-positive room count', async () => {
      await expect(service.quoteStay('h-1', 'r-1', '2027-02-03', '2027-02-01', 1)).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.quoteStay('h-1', 'r-1', '2027-02-01', '2027-02-03', 0)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('setAvailabilityRange (merge fix, Phase 5)', () => {
    it('creates one row per date in the inclusive range', async () => {
      availability.findOne.mockResolvedValue(null);
      const rows = await service.setAvailabilityRange(
        'h-1',
        'r-1',
        { from: '2027-03-01', to: '2027-03-03', roomsFree: 5, priceForDate: 5500 },
        user('u-hotel-admin', 'hotel_admin'),
      );
      expect(rows).toHaveLength(3);
      expect(availability.create).toHaveBeenCalledTimes(3);
      expect(availability.create).toHaveBeenCalledWith(
        expect.objectContaining({ date: '2027-03-02', roomsFree: 5, priceForDate: 5500 }),
      );
    });

    it('rejects a reversed range and a past start date', async () => {
      await expect(
        service.setAvailabilityRange(
          'h-1',
          'r-1',
          { from: '2027-03-03', to: '2027-03-01', roomsFree: 1 },
          user('u-hotel-admin', 'hotel_admin'),
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.setAvailabilityRange(
          'h-1',
          'r-1',
          { from: '2020-01-01', to: '2020-01-02', roomsFree: 1 },
          user('u-hotel-admin', 'hotel_admin'),
        ),
      ).rejects.toThrow('past date');
    });

    it('rejects ranges longer than 90 days', async () => {
      await expect(
        service.setAvailabilityRange(
          'h-1',
          'r-1',
          { from: '2027-01-01', to: '2027-05-01', roomsFree: 1 },
          user('u-hotel-admin', 'hotel_admin'),
        ),
      ).rejects.toThrow('at most 90 days');
    });
  });
});
