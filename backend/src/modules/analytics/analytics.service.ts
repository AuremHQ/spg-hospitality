import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { resolveRestaurantId } from '../../common/helpers/resolve-restaurant';
import { Booking } from '../../database/entities/booking.entity';
import { Call } from '../../database/entities/call.entity';
import { HotelBooking } from '../../database/entities/hotel-booking.entity';
import { Notification } from '../../database/entities/notification.entity';
import { Payment } from '../../database/entities/payment.entity';
import { Restaurant } from '../../database/entities/restaurant.entity';
import { RestaurantTable } from '../../database/entities/table.entity';
import { Room } from '../../database/entities/room.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import { parseDateParam, round2, utcDateString } from '../offers/helpers/lane2-helpers';

export interface AnalyticsQuery {
  restaurantId?: string;
  from?: string;
  to?: string;
}

export interface AnalyticsOverview {
  scope: { restaurantId: string | null };
  range: { from: string | null; to: string | null };
  bookings: { total: number; byStatus: Record<string, number>; trend: Array<{ date: string; count: number }> };
  revenue: { totalConfirmed: number; confirmedCount: number; currency: string };
  occupancy: {
    tables: { total: number; booked: number; rate: number };
    rooms: { total: number; booked: number; rate: number };
  };
  calls: { total: number; byOutcome: Record<string, number> };
  notifications: { total: number; delivered: number; deliveryRate: number };
}

function countBy<T>(rows: T[], key: (r: T) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) {
    const k = key(r);
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

/**
 * Dashboard aggregates — blueprint §14 item 13. Read-only, computed
 * live from existing tables; no new tables, no caches.
 *
 * Occupancy: tables/rooms with at least one confirmed or completed
 * booking in the range (all time when no range is given). Revenue:
 * sum of CONFIRMED payments. Notification delivery rate: delivered +
 * read over all notifications that left the queue (sent/delivered/
 * read/failed). Dates are calendar dates (UTC getters).
 */
@Injectable()
export class AnalyticsService {
  constructor(
    @InjectRepository(Booking) private readonly bookings: Repository<Booking>,
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectRepository(Call) private readonly calls: Repository<Call>,
    @InjectRepository(Notification) private readonly notifications: Repository<Notification>,
    @InjectRepository(RestaurantTable) private readonly tables: Repository<RestaurantTable>,
    @InjectRepository(Room) private readonly rooms: Repository<Room>,
    @InjectRepository(HotelBooking) private readonly hotelBookings: Repository<HotelBooking>,
    @InjectRepository(Restaurant) private readonly restaurants: Repository<Restaurant>,
  ) {}

  async getOverview(query: AnalyticsQuery, user: JwtPayload, now: Date = new Date()): Promise<AnalyticsOverview> {
    const from = parseDateParam(query.from, 'from');
    const to = parseDateParam(query.to, 'to');
    if (from && to && to < from) throw new BadRequestException('to must be on or after from');
    let restaurantId: string | null = null;
    if (query.restaurantId) {
      restaurantId = await resolveRestaurantId(this.restaurants, query.restaurantId, user);
    } else if (user.role !== 'super_admin') {
      throw new ForbiddenException('Pass restaurantId (or "me") to scope this view');
    }

    const inRange = (dateStr: string): boolean =>
      (!from || dateStr >= from) && (!to || dateStr <= to);

    let bookings = await this.bookings.find();
    if (restaurantId) bookings = bookings.filter((b) => b.restaurantId === restaurantId);
    const rangedBookings = bookings.filter((b) => inRange(b.date));
    const activeBookings = rangedBookings.filter(
      (b) => b.status === 'confirmed' || b.status === 'completed',
    );

    let payments = await this.payments.find();
    if (restaurantId) payments = payments.filter((p) => p.restaurantId === restaurantId);
    const rangedPayments = payments.filter((p) => inRange(utcDateString(p.recordedAt)));
    const confirmed = rangedPayments.filter((p) => p.status === 'confirmed');

    let calls = await this.calls.find();
    if (restaurantId) calls = calls.filter((c) => c.restaurantId === restaurantId);
    const rangedCalls = calls.filter((c) => inRange(utcDateString(c.createdAt)));

    const notifications = await this.notifications.find();
    const rangedNotifications = notifications.filter((n) => inRange(utcDateString(n.createdAt)));

    let tables = await this.tables.find();
    if (restaurantId) tables = tables.filter((t) => t.restaurantId === restaurantId);
    const bookedTableIds = new Set(
      activeBookings.map((b) => b.tableId).filter((id): id is string => Boolean(id)),
    );

    const rooms = await this.rooms.find();
    const hotelBookings = await this.hotelBookings.find();
    const activeHotel = hotelBookings.filter(
      (h) => h.status === 'confirmed' || h.status === 'completed',
    );
    const bookedRoomIds = new Set(activeHotel.map((h) => h.roomId));

    const trendMap = countBy(rangedBookings, (b) => b.date);
    const trend = Object.keys(trendMap)
      .sort()
      .map((date) => ({ date, count: trendMap[date] }));

    const attempted = rangedNotifications.filter((n) => n.status !== 'queued');
    const delivered = rangedNotifications.filter((n) => n.status === 'delivered' || n.status === 'read');

    return {
      scope: { restaurantId },
      range: { from: from ?? null, to: to ?? null },
      bookings: { total: rangedBookings.length, byStatus: countBy(rangedBookings, (b) => b.status), trend },
      revenue: {
        totalConfirmed: round2(confirmed.reduce((sum, p) => sum + p.amount, 0)),
        confirmedCount: confirmed.length,
        currency: 'INR',
      },
      occupancy: {
        tables: {
          total: tables.length,
          booked: [...bookedTableIds].filter((id) => tables.some((t) => t.id === id)).length,
          rate: tables.length === 0 ? 0 : round2(bookedTableIds.size / tables.length),
        },
        rooms: {
          total: rooms.length,
          booked: bookedRoomIds.size,
          rate: rooms.length === 0 ? 0 : round2(bookedRoomIds.size / rooms.length),
        },
      },
      calls: { total: rangedCalls.length, byOutcome: countBy(rangedCalls, (c) => c.outcome) },
      notifications: {
        total: rangedNotifications.length,
        delivered: delivered.length,
        deliveryRate: attempted.length === 0 ? 0 : round2(delivered.length / attempted.length),
      },
    };
  }
}
