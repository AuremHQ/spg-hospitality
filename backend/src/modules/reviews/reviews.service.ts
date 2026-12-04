import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { resolveHotelId } from '../../common/helpers/resolve-hotel';
import { resolveRestaurantId } from '../../common/helpers/resolve-restaurant';
import { Booking } from '../../database/entities/booking.entity';
import { Hotel } from '../../database/entities/hotel.entity';
import { HotelBooking } from '../../database/entities/hotel-booking.entity';
import { Restaurant } from '../../database/entities/restaurant.entity';
import { Review } from '../../database/entities/review.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import type { CreateHotelReviewDto } from './dto/create-hotel-review.dto';
import type { CreateReviewDto } from './dto/create-review.dto';
import type { ReplyReviewDto } from './dto/reply-review.dto';

/** Booking statuses that count as "visited" for the review rule. */
const REVIEWABLE_BOOKING_STATUSES = ['confirmed', 'completed'];

export const REVIEWS_PAGE_SIZE = 20;

export interface ReviewListMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ReviewList {
  items: Review[];
  meta: ReviewListMeta;
  /** Mean rating across ALL reviews of the restaurant, 2 decimals, null if none. */
  averageRating: number | null;
  reviewCount: number;
}

/**
 * Restaurant + hotel reviews — blueprint §4, §11.
 *
 * Restaurants (Phase 4) and hotels (Phase 5): drivers and guides are
 * still Phase 2 scope and are rejected (there is no endpoint for them).
 *
 * - A customer may review only a place they have actually booked:
 *   restaurants need a confirmed/completed booking; hotels need a
 *   COMPLETED stay (the stay must be over).
 * - Hotels: one review per booking (enforced by the unique index on
 *   reviews.hotel_booking_id, migration 0032); the hotel can reply once.
 * - The public list is newest first, 20 per page, with the average
 *   rating and the total count alongside the page.
 * - Only the place's own admin (or super admin) may reply.
 */
@Injectable()
export class ReviewsService {
  constructor(
    @InjectRepository(Review)
    private readonly reviews: Repository<Review>,
    @InjectRepository(Restaurant)
    private readonly restaurants: Repository<Restaurant>,
    @InjectRepository(Booking)
    private readonly bookings: Repository<Booking>,
    @InjectRepository(Hotel)
    private readonly hotels: Repository<Hotel>,
    @InjectRepository(HotelBooking)
    private readonly hotelBookings: Repository<HotelBooking>,
  ) {}

  /** Create a review — the caller must have a confirmed/completed booking. */
  async create(restaurantId: string, dto: CreateReviewDto, user: JwtPayload): Promise<Review> {
    const restaurant = await this.restaurants.findOne({ where: { id: restaurantId } });
    if (!restaurant) throw new NotFoundException(`Restaurant ${restaurantId} not found`);
    const booking = await this.bookings.findOne({
      where: {
        customerId: user.sub,
        restaurantId,
        status: In(REVIEWABLE_BOOKING_STATUSES),
      },
    });
    if (!booking) {
      throw new ForbiddenException(
        'You can only review a restaurant you have booked (confirmed or completed booking required)',
      );
    }
    const review = this.reviews.create({
      customerId: user.sub,
      restaurantId,
      rating: dto.rating,
      text: dto.text,
      // Photo URLs are plain strings; jsonb stores them as-is.
      photos: (dto.photos ?? []) as unknown as Review['photos'],
    });
    return this.reviews.save(review);
  }

  /**
   * Public list — newest first, paginated, with average rating + count.
   * The admin panel's "me" id resolves to the caller's own restaurant
   * when a restaurant_admin token is present (merge fix, Phase 4);
   * without a token the list stays public and "me" is rejected.
   */
  async list(
    restaurantId: string,
    page: number,
    limit: number,
    user?: JwtPayload | null,
  ): Promise<ReviewList> {
    const resolvedId =
      restaurantId === 'me'
        ? await resolveRestaurantId(this.restaurants, restaurantId, this.requireAdmin(user))
        : restaurantId;
    const restaurant = await this.restaurants.findOne({ where: { id: resolvedId } });
    if (!restaurant) throw new NotFoundException(`Restaurant ${resolvedId} not found`);
    const [items, total, average] = await Promise.all([
      this.reviews.find({
        where: { restaurantId: resolvedId },
        order: { createdAt: 'DESC' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.reviews.count({ where: { restaurantId: resolvedId } }),
      this.reviews.average('rating', { restaurantId: resolvedId }),
    ]);
    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
      averageRating: average === null ? null : Math.round(average * 100) / 100,
      reviewCount: total,
    };
  }

  /** "me" needs a signed-in restaurant admin; anyone else is refused. */
  private requireAdmin(user?: JwtPayload | null): JwtPayload {
    if (!user) {
      throw new ForbiddenException('Sign in to use "me" as the restaurant');
    }
    return user;
  }

  /** Set (or replace) the restaurant's reply to one of its reviews. */
  async reply(
    restaurantId: string,
    reviewId: string,
    dto: ReplyReviewDto,
    user: JwtPayload,
  ): Promise<Review> {
    const review = await this.reviews.findOne({ where: { id: reviewId, restaurantId } });
    if (!review) throw new NotFoundException(`Review ${reviewId} not found`);
    await this.assertRestaurantAccess(restaurantId, user);
    review.reply = dto.reply;
    return this.reviews.save(review);
  }

  // ---- Hotels (Phase 5) ----

  /**
   * Create a hotel review — only after a COMPLETED stay, one review per
   * booking. The booking id is in the body: it proves which stay is
   * being reviewed and is the one-review-per-booking key.
   */
  async createHotelReview(
    hotelId: string,
    dto: CreateHotelReviewDto,
    user: JwtPayload,
  ): Promise<Review> {
    const hotel = await this.hotels.findOne({ where: { id: hotelId } });
    if (!hotel) throw new NotFoundException(`Hotel ${hotelId} not found`);
    const booking = await this.hotelBookings.findOne({
      where: { id: dto.hotelBookingId, hotelId, customerId: user.sub },
    });
    if (!booking) {
      throw new ForbiddenException('You can only review a hotel stay you booked');
    }
    if (booking.status !== 'completed') {
      throw new ForbiddenException('You can review a hotel stay only after it is completed');
    }
    const existing = await this.reviews.findOne({
      where: { hotelBookingId: booking.id },
    });
    if (existing) {
      throw new ForbiddenException('This stay has already been reviewed');
    }
    const review = this.reviews.create({
      customerId: user.sub,
      hotelId,
      hotelBookingId: booking.id,
      rating: dto.rating,
      text: dto.text,
      photos: (dto.photos ?? []) as unknown as Review['photos'],
    });
    return this.reviews.save(review);
  }

  /**
   * Public hotel review list — newest first, paginated, with average
   * rating + count. "me" resolves to the caller's own hotel (hotel admin).
   */
  async listForHotel(
    hotelId: string,
    page: number,
    limit: number,
    user?: JwtPayload | null,
  ): Promise<ReviewList> {
    const resolvedId =
      hotelId === 'me'
        ? await resolveHotelId(this.hotels, hotelId, this.requireAdmin(user))
        : hotelId;
    const hotel = await this.hotels.findOne({ where: { id: resolvedId } });
    if (!hotel) throw new NotFoundException(`Hotel ${resolvedId} not found`);
    const [items, total, average] = await Promise.all([
      this.reviews.find({
        where: { hotelId: resolvedId },
        order: { createdAt: 'DESC' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.reviews.count({ where: { hotelId: resolvedId } }),
      this.reviews.average('rating', { hotelId: resolvedId }),
    ]);
    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
      averageRating: average === null ? null : Math.round(average * 100) / 100,
      reviewCount: total,
    };
  }

  /** Set (or replace) the hotel's reply to one of its reviews. */
  async replyToHotelReview(
    hotelId: string,
    reviewId: string,
    dto: ReplyReviewDto,
    user: JwtPayload,
  ): Promise<Review> {
    const review = await this.reviews.findOne({ where: { id: reviewId, hotelId } });
    if (!review) throw new NotFoundException(`Review ${reviewId} not found`);
    await this.assertHotelAccess(hotelId, user);
    review.reply = dto.reply;
    return this.reviews.save(review);
  }

  /** Hotel admins act only on their own hotel; super admin on any. */
  private async assertHotelAccess(hotelId: string, user: JwtPayload): Promise<void> {
    if (user.role === 'super_admin') return;
    if (user.role !== 'hotel_admin') {
      throw new ForbiddenException(`Role '${user.role}' cannot reply to reviews`);
    }
    const hotel = await this.hotels.findOne({ where: { id: hotelId } });
    if (!hotel || hotel.adminUserId !== user.sub) {
      throw new ForbiddenException('This hotel is not yours');
    }
  }

  /** Restaurant admins act only on their own restaurant; super admin on any. */
  private async assertRestaurantAccess(restaurantId: string, user: JwtPayload): Promise<void> {
    if (user.role === 'super_admin') return;
    if (user.role !== 'restaurant_admin') {
      throw new ForbiddenException(`Role '${user.role}' cannot reply to reviews`);
    }
    const restaurant = await this.restaurants.findOne({ where: { id: restaurantId } });
    if (!restaurant || restaurant.adminUserId !== user.sub) {
      throw new ForbiddenException('This restaurant is not yours');
    }
  }
}
