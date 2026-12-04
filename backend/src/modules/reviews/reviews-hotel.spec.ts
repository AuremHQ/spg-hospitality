import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { HotelBooking } from '../../database/entities/hotel-booking.entity';
import { Review } from '../../database/entities/review.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import type { CreateHotelReviewDto } from './dto/create-hotel-review.dto';
import { ReviewsService } from './reviews.service';

type MockRepo = {
  find: jest.Mock;
  findOne: jest.Mock;
  count: jest.Mock;
  average: jest.Mock;
  save: jest.Mock;
  create: jest.Mock;
};

function mockRepo(): MockRepo {
  return {
    find: jest.fn(),
    findOne: jest.fn(),
    count: jest.fn(),
    average: jest.fn(),
    save: jest.fn((entity: unknown) => Promise.resolve(entity)),
    create: jest.fn((values: unknown) => values),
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
};

const completedStay = {
  id: 'hb-1',
  customerId: 'u-cust',
  hotelId: 'h-1',
  status: 'completed',
} as HotelBooking;

describe('ReviewsService — hotel reviews (Phase 5)', () => {
  let reviews: MockRepo;
  let restaurants: MockRepo;
  let bookings: MockRepo;
  let hotels: MockRepo;
  let hotelBookings: MockRepo;
  let service: ReviewsService;

  beforeEach(() => {
    reviews = mockRepo();
    restaurants = mockRepo();
    bookings = mockRepo();
    hotels = mockRepo();
    hotelBookings = mockRepo();
    service = new ReviewsService(
      reviews as never,
      restaurants as never,
      bookings as never,
      hotels as never,
      hotelBookings as never,
    );
    hotels.findOne.mockResolvedValue(hotelRow);
    hotelBookings.findOne.mockResolvedValue(completedStay);
    reviews.findOne.mockResolvedValue(null);
    reviews.find.mockResolvedValue([]);
    reviews.count.mockResolvedValue(0);
    reviews.average.mockResolvedValue(null);
  });

  const dto: CreateHotelReviewDto = { rating: 5, text: 'Great stay', hotelBookingId: 'hb-1' };

  describe('createHotelReview', () => {
    it('creates a review for a completed stay', async () => {
      const saved = await service.createHotelReview('h-1', dto, user('u-cust', 'customer'));
      expect(saved.hotelId).toBe('h-1');
      expect(saved.hotelBookingId).toBe('hb-1');
      expect(saved.rating).toBe(5);
    });

    it('refuses a review before the stay is completed', async () => {
      hotelBookings.findOne.mockResolvedValue({ ...completedStay, status: 'confirmed' });
      await expect(
        service.createHotelReview('h-1', dto, user('u-cust', 'customer')),
      ).rejects.toThrow('only after it is completed');
    });

    it('refuses a review for a stay the caller did not book', async () => {
      hotelBookings.findOne.mockResolvedValue(null);
      await expect(
        service.createHotelReview('h-1', dto, user('u-cust', 'customer')),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('refuses a second review for the same booking', async () => {
      reviews.findOne.mockResolvedValue({ id: 'rev-1' } as Review);
      await expect(
        service.createHotelReview('h-1', dto, user('u-cust', 'customer')),
      ).rejects.toThrow('already been reviewed');
    });

    it('404s on an unknown hotel', async () => {
      hotels.findOne.mockResolvedValue(null);
      await expect(
        service.createHotelReview('h-nope', dto, user('u-cust', 'customer')),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('listForHotel', () => {
    it('returns {items, meta} with average rating and count', async () => {
      reviews.find.mockResolvedValue([{ id: 'rev-1', rating: 5 }]);
      reviews.count.mockResolvedValue(1);
      reviews.average.mockResolvedValue(5);
      const result = await service.listForHotel('h-1', 1, 20);
      expect(result.items).toHaveLength(1);
      expect(result.averageRating).toBe(5);
      expect(result.reviewCount).toBe(1);
      expect(result.meta).toEqual({ page: 1, limit: 20, total: 1, totalPages: 1 });
    });

    it('resolves "me" to the caller’s own hotel', async () => {
      await service.listForHotel('me', 1, 20, user('u-hotel-admin', 'hotel_admin'));
      expect(hotels.findOne).toHaveBeenCalledWith({
        where: { adminUserId: 'u-hotel-admin' },
      });
    });
  });

  describe('replyToHotelReview', () => {
    it('lets the hotel’s own admin reply once', async () => {
      reviews.findOne.mockResolvedValue({ id: 'rev-1', hotelId: 'h-1' } as Review);
      const saved = await service.replyToHotelReview(
        'h-1',
        'rev-1',
        { reply: 'Thank you!' },
        user('u-hotel-admin', 'hotel_admin'),
      );
      expect(saved.reply).toBe('Thank you!');
    });

    it('refuses another hotel’s admin replying', async () => {
      reviews.findOne.mockResolvedValue({ id: 'rev-1', hotelId: 'h-1' } as Review);
      await expect(
        service.replyToHotelReview('h-1', 'rev-1', { reply: 'Hi' }, user('u-other', 'hotel_admin')),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });
});
