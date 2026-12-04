import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Booking } from '../../database/entities/booking.entity';
import { Restaurant } from '../../database/entities/restaurant.entity';
import { Review } from '../../database/entities/review.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import type { CreateReviewDto } from './dto/create-review.dto';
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

const moets = {
  id: 'r-moets',
  name: 'Moets Since 1965',
  status: 'approved',
  adminUserId: 'u-rest-admin',
} as unknown as Restaurant;

function review(id: string, overrides: Partial<Review> = {}): Review {
  return {
    id,
    customerId: 'u-cust',
    restaurantId: 'r-moets',
    rating: 5,
    text: 'Great food',
    photos: [],
    createdAt: new Date('2026-12-04T12:00:00Z'),
    ...overrides,
  } as Review;
}

function user(sub: string, role: string): JwtPayload {
  return { sub, role };
}

describe('ReviewsService', () => {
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
    restaurants.findOne.mockResolvedValue(moets);
  });

  describe('create', () => {
    const dto: CreateReviewDto = { rating: 5, text: 'Great food' };

    it('creates a review when the customer has a confirmed booking', async () => {
      bookings.findOne.mockResolvedValue({ id: 'b-1', status: 'confirmed' } as Booking);
      const saved = await service.create('r-moets', dto, user('u-cust', 'customer'));
      expect(bookings.findOne).toHaveBeenCalledWith({
        where: {
          customerId: 'u-cust',
          restaurantId: 'r-moets',
          status: expect.anything(),
        },
      });
      expect(reviews.create).toHaveBeenCalledWith(
        expect.objectContaining({ customerId: 'u-cust', restaurantId: 'r-moets', rating: 5 }),
      );
      expect(saved.rating).toBe(5);
    });

    it('creates a review when the customer has a completed booking', async () => {
      bookings.findOne.mockResolvedValue({ id: 'b-1', status: 'completed' } as Booking);
      await service.create('r-moets', dto, user('u-cust', 'customer'));
      expect(reviews.save).toHaveBeenCalled();
    });

    it('stores photo URLs when provided', async () => {
      bookings.findOne.mockResolvedValue({ id: 'b-1', status: 'confirmed' } as Booking);
      await service.create(
        'r-moets',
        { rating: 4, photos: ['https://example.com/a.jpg'] },
        user('u-cust', 'customer'),
      );
      expect(reviews.create).toHaveBeenCalledWith(
        expect.objectContaining({ photos: ['https://example.com/a.jpg'] }),
      );
    });

    it('403s when the customer has no booking for the restaurant', async () => {
      bookings.findOne.mockResolvedValue(null);
      await expect(
        service.create('r-moets', dto, user('u-cust', 'customer')),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(reviews.save).not.toHaveBeenCalled();
    });

    it('403s when the only booking is cancelled', async () => {
      // A cancelled booking does not satisfy the rule: the repository lookup
      // is scoped to confirmed/completed, so a cancelled-only customer
      // finds nothing.
      bookings.findOne.mockResolvedValue(null);
      await expect(
        service.create('r-moets', dto, user('u-cust', 'customer')),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('404s for an unknown restaurant', async () => {
      restaurants.findOne.mockResolvedValue(null);
      await expect(
        service.create('r-nope', dto, user('u-cust', 'customer')),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('list', () => {
    it('returns newest-first page with average rating + count', async () => {
      const r1 = review('rev-1', { createdAt: new Date('2026-12-04T12:00:00Z') });
      const r2 = review('rev-2', { createdAt: new Date('2026-12-03T12:00:00Z') });
      reviews.find.mockResolvedValue([r1, r2]);
      reviews.count.mockResolvedValue(2);
      reviews.average.mockResolvedValue(4.5);
      const result = await service.list('r-moets', 1, 20);
      expect(reviews.find).toHaveBeenCalledWith({
        where: { restaurantId: 'r-moets' },
        order: { createdAt: 'DESC' },
        skip: 0,
        take: 20,
      });
      expect(result.items).toEqual([r1, r2]);
      expect(result.averageRating).toBe(4.5);
      expect(result.reviewCount).toBe(2);
      expect(result.meta).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
    });

    it('paginates: page 2 skips the first page', async () => {
      reviews.find.mockResolvedValue([]);
      reviews.count.mockResolvedValue(25);
      reviews.average.mockResolvedValue(4);
      const result = await service.list('r-moets', 2, 20);
      expect(reviews.find).toHaveBeenCalledWith(expect.objectContaining({ skip: 20, take: 20 }));
      expect(result.meta).toEqual({ page: 2, limit: 20, total: 25, totalPages: 2 });
    });

    it('averageRating is null and totalPages 0 when there are no reviews', async () => {
      reviews.find.mockResolvedValue([]);
      reviews.count.mockResolvedValue(0);
      reviews.average.mockResolvedValue(null);
      const result = await service.list('r-moets', 1, 20);
      expect(result.averageRating).toBeNull();
      expect(result.reviewCount).toBe(0);
      expect(result.meta.totalPages).toBe(0);
    });

    it('404s for an unknown restaurant', async () => {
      restaurants.findOne.mockResolvedValue(null);
      await expect(service.list('r-nope', 1, 20)).rejects.toBeInstanceOf(NotFoundException);
    });

    it("list('me') resolves to the admin's own restaurant (merge fix, Phase 4)", async () => {
      reviews.find.mockResolvedValue([]);
      reviews.count.mockResolvedValue(0);
      reviews.average.mockResolvedValue(null);
      const result = await service.list('me', 1, 20, user('u-rest-admin', 'restaurant_admin'));
      expect(restaurants.findOne).toHaveBeenCalledWith({
        where: { adminUserId: 'u-rest-admin' },
      });
      expect(result.meta.total).toBe(0);
    });

    it("list('me') without a token is refused", async () => {
      await expect(service.list('me', 1, 20, null)).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('reply', () => {
    it('lets the restaurant admin reply to its own review', async () => {
      const rev = review('rev-1');
      reviews.findOne.mockResolvedValue(rev);
      const saved = await service.reply(
        'r-moets',
        'rev-1',
        { reply: 'Thank you!' },
        user('u-rest-admin', 'restaurant_admin'),
      );
      expect(saved.reply).toBe('Thank you!');
      expect(reviews.save).toHaveBeenCalledWith(expect.objectContaining({ reply: 'Thank you!' }));
    });

    it('lets super admin reply to any restaurant review', async () => {
      reviews.findOne.mockResolvedValue(review('rev-1'));
      await service.reply('r-moets', 'rev-1', { reply: 'Thanks!' }, user('u-super', 'super_admin'));
      expect(reviews.save).toHaveBeenCalled();
    });

    it('403s when another restaurant admin tries to reply', async () => {
      reviews.findOne.mockResolvedValue(review('rev-1'));
      await expect(
        service.reply(
          'r-moets',
          'rev-1',
          { reply: 'Hi' },
          user('u-other-admin', 'restaurant_admin'),
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(reviews.save).not.toHaveBeenCalled();
    });

    it('404s for a review of a different restaurant', async () => {
      reviews.findOne.mockResolvedValue(null);
      await expect(
        service.reply('r-moets', 'rev-nope', { reply: 'Hi' }, user('u-super', 'super_admin')),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
