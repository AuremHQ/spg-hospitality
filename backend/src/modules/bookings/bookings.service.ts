import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { OperatingHours } from '../../database/entities/operating-hours.entity';
import { Restaurant } from '../../database/entities/restaurant.entity';
import { RestaurantTable } from '../../database/entities/table.entity';
import { Booking } from '../../database/entities/booking.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import { NotificationEventBus } from '../notifications/notifications.event-bus';
import type { OperatingHoursRow } from '../discovery/logic/types';
import type { CreateBookingDto } from './dto/create-booking.dto';
import {
  LARGE_GROUP_THRESHOLD,
  computeBookedPrice,
  freeTableCount,
  generateSlotsForDay,
  isPastDate,
  isSlotWithinHours,
  isValidDateString,
  isValidTimeSlot,
  pickTable,
  validateChannel,
} from './logic/availability';

/** Booking statuses that hold a table (matches the partial unique index). */
const ACTIVE_STATUSES = ['pending', 'confirmed'];

function hoursRows(hours: OperatingHours[]): OperatingHoursRow[] {
  return hours.map((h) => ({
    restaurant_id: h.restaurantId,
    day_of_week: h.dayOfWeek,
    open_time: h.openTime ?? '',
    close_time: h.closeTime ?? '',
    is_closed: h.isClosed,
  }));
}

/** Day of week (0 = Sunday) for a "YYYY-MM-DD" calendar date. */
function dayOfWeek(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

function isUniqueViolation(error: unknown): boolean {
  const code =
    (error as { code?: string })?.code ??
    (error as { driverError?: { code?: string } })?.driverError?.code;
  return code === '23505';
}

export interface AvailabilitySlot {
  timeSlot: string;
  freeTables: number;
  available: boolean;
}

export interface Availability {
  restaurantId: string;
  date: string;
  totalTables: number;
  largeGroupThreshold: number;
  slots: AvailabilitySlot[];
}

/**
 * Bookings — blueprint §4, §11, §18.
 *
 * - Tables are atomic: one whole table per booking, never split seats.
 * - Creation runs in a DB transaction with a pessimistic slot-lock on the
 *   restaurant's tables; the unique partial index
 *   idx_bookings_no_double_book is the backstop and surfaces as 409
 *   "That time just got booked".
 * - GROUP bookings need restaurant approval (approvalNeeded, stay pending
 *   until confirm); FIT confirms instantly.
 * - Notifications go out on the event bus after the DB commit — a failed
 *   notification never loses the booking.
 */
@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    @InjectRepository(Booking)
    private readonly bookings: Repository<Booking>,
    @InjectRepository(Restaurant)
    private readonly restaurants: Repository<Restaurant>,
    @InjectRepository(RestaurantTable)
    private readonly tables: Repository<RestaurantTable>,
    @InjectRepository(OperatingHours)
    private readonly hours: Repository<OperatingHours>,
    private readonly dataSource: DataSource,
    private readonly events: NotificationEventBus,
  ) {}

  /** Live availability for one restaurant + date (blueprint §4, §18). */
  async getAvailability(restaurantId: string, date: string): Promise<Availability> {
    if (!isValidDateString(date)) {
      throw new BadRequestException('date must be YYYY-MM-DD');
    }
    if (isPastDate(date)) {
      throw new BadRequestException('Cannot check availability for a past date');
    }
    const restaurant = await this.restaurants.findOne({ where: { id: restaurantId } });
    if (!restaurant) throw new NotFoundException(`Restaurant ${restaurantId} not found`);
    const [hours, tables, bookings] = await Promise.all([
      this.hours.find({ where: { restaurantId } }),
      this.tables.find({ where: { restaurantId } }),
      this.bookings.find({
        where: { restaurantId, date, status: In(ACTIVE_STATUSES) },
      }),
    ]);
    const rows = hoursRows(hours);
    const summaries = tables.map((t) => ({
      id: t.id,
      seats: t.seats,
      area: t.area,
      walkinHold: t.walkinHold,
      status: t.status,
    }));
    const slots = generateSlotsForDay(rows, dayOfWeek(date)).map((timeSlot) => {
      const bookedIds = new Set(
        bookings
          .filter((b) => b.timeSlot === timeSlot && b.tableId)
          .map((b) => b.tableId as string),
      );
      const freeTables = freeTableCount(summaries, bookedIds);
      return { timeSlot, freeTables, available: freeTables > 0 };
    });
    return {
      restaurantId,
      date,
      totalTables: tables.length,
      largeGroupThreshold: LARGE_GROUP_THRESHOLD,
      slots,
    };
  }

  /** Create a GROUP or FIT booking (blueprint §18). */
  async create(dto: CreateBookingDto, user: JwtPayload): Promise<Booking> {
    if (!isValidDateString(dto.date)) {
      throw new BadRequestException('date must be YYYY-MM-DD');
    }
    if (isPastDate(dto.date)) {
      throw new BadRequestException('Cannot book a date in the past');
    }
    if (!isValidTimeSlot(dto.timeSlot)) {
      throw new BadRequestException('timeSlot must be HH:MM (24-hour)');
    }
    if (!dto.partySize || dto.partySize < 1) {
      throw new BadRequestException('partySize must be at least 1');
    }

    // The booking actor decides the channel: a driver/guide books for their
    // guest from their own app, a company books for its guest/staff, a
    // customer books direct. Restaurant/super admins may book any channel
    // (e.g. by phone for a guest).
    let channel = dto.bookingChannel ?? 'direct';
    let driverId = dto.driverId;
    let guideId = dto.guideId;
    if (user.role === 'driver') {
      if (dto.bookingChannel && dto.bookingChannel !== 'with_driver') {
        throw new BadRequestException('Drivers book with the with_driver channel');
      }
      channel = 'with_driver';
      driverId = user.sub;
    } else if (user.role === 'guide') {
      if (dto.bookingChannel && dto.bookingChannel !== 'with_guide') {
        throw new BadRequestException('Guides book with the with_guide channel');
      }
      channel = 'with_guide';
      guideId = user.sub;
    } else if (user.role === 'company') {
      if (dto.bookingChannel && dto.bookingChannel !== 'company') {
        throw new BadRequestException('Company accounts book with the company channel');
      }
      channel = 'company';
    } else if (user.role === 'customer' && channel !== 'direct') {
      throw new BadRequestException(
        'Customers book direct; drivers, guides and companies book for their guest',
      );
    }

    const channelError = validateChannel(channel, {
      driverId,
      guideId,
      companyId: dto.companyId,
      guestName: dto.guestName,
      guestPhone: dto.guestPhone,
    });
    if (channelError) throw new BadRequestException(channelError);

    const bookingType = dto.bookingType ?? 'FIT';
    const approvalNeeded = bookingType === 'GROUP';

    let saved: Booking;
    let restaurantName: string;
    try {
      const result = await this.dataSource.transaction(async (manager) => {
        const restaurants = manager.getRepository(Restaurant);
        const hoursRepo = manager.getRepository(OperatingHours);
        const tablesRepo = manager.getRepository(RestaurantTable);
        const bookingsRepo = manager.getRepository(Booking);

        const restaurant = await restaurants.findOne({ where: { id: dto.restaurantId } });
        if (!restaurant) {
          throw new NotFoundException(`Restaurant ${dto.restaurantId} not found`);
        }
        const hours = await hoursRepo.find({ where: { restaurantId: dto.restaurantId } });
        if (!isSlotWithinHours(hoursRows(hours), dayOfWeek(dto.date), dto.timeSlot)) {
          throw new BadRequestException('That time is outside the restaurant opening hours');
        }
        // Slot-lock: hold the restaurant's tables for the rest of the
        // transaction so two concurrent creates cannot pick the same table.
        const tables = await tablesRepo.find({
          where: { restaurantId: dto.restaurantId },
          lock: { mode: 'pessimistic_write' },
        });
        const existing = await bookingsRepo.find({
          where: {
            restaurantId: dto.restaurantId,
            date: dto.date,
            timeSlot: dto.timeSlot,
            status: In(ACTIVE_STATUSES),
          },
        });
        const bookedIds = new Set(
          existing.filter((b) => b.tableId).map((b) => b.tableId as string),
        );
        const table = pickTable(
          tables.map((t) => ({
            id: t.id,
            seats: t.seats,
            area: t.area,
            walkinHold: t.walkinHold,
            status: t.status,
          })),
          bookedIds,
          dto.partySize,
          dto.areaPreference,
        );
        if (!table) {
          throw new ConflictException('No table available for that time and party size');
        }
        const booking = bookingsRepo.create({
          customerId: user.sub,
          restaurantId: dto.restaurantId,
          tableId: table.id,
          date: dto.date,
          timeSlot: dto.timeSlot,
          partySize: dto.partySize,
          areaPreference: dto.areaPreference,
          specialRequests: dto.specialRequests,
          status: approvalNeeded ? 'pending' : 'confirmed',
          source: dto.source ?? 'app',
          bookingChannel: channel,
          bookingType,
          groupContactPerson: dto.groupContactPerson,
          groupSize: bookingType === 'GROUP' ? (dto.groupSize ?? dto.partySize) : undefined,
          groupRate: dto.groupRate,
          depositAmount: dto.depositAmount,
          depositStatus: dto.depositStatus,
          approvalNeeded,
          driverId,
          guideId,
          companyId: dto.companyId,
          guestName: dto.guestName,
          guestPhone: dto.guestPhone,
          bookedPrice:
            computeBookedPrice(bookingType, dto.groupRate, restaurant.priceForTwo ?? null) ??
            undefined,
          callId: dto.callId,
        });
        const savedBooking = await bookingsRepo.save(booking);
        return { booking: savedBooking, restaurantName: restaurant.name };
      });
      saved = result.booking;
      restaurantName = result.restaurantName;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('That time just got booked');
      }
      throw error;
    }

    // Notify after the commit: confirmation goes to the guest by push +
    // WhatsApp (blueprint §3). A failed notification never loses the booking.
    this.notifyBooking('booking_created', saved, restaurantName);
    return saved;
  }

  /** The caller's own bookings (customerId = the caller's user id). */
  async listMine(userId: string): Promise<Booking[]> {
    return this.bookings.find({
      where: { customerId: userId },
      order: { createdAt: 'DESC' },
    });
  }

  /** A restaurant's bookings — its own admin, or super admin. */
  async listForRestaurant(restaurantId: string, user: JwtPayload): Promise<Booking[]> {
    const restaurant = await this.restaurants.findOne({ where: { id: restaurantId } });
    if (!restaurant) throw new NotFoundException(`Restaurant ${restaurantId} not found`);
    if (user.role === 'restaurant_admin' && restaurant.adminUserId !== user.sub) {
      throw new ForbiddenException('This restaurant is not yours');
    }
    return this.bookings.find({
      where: { restaurantId },
      order: { date: 'ASC', timeSlot: 'ASC' },
    });
  }

  /** Confirm a pending (GROUP) booking — restaurant admin or super admin. */
  async confirm(id: string, user: JwtPayload): Promise<Booking> {
    const booking = await this.loadBooking(id);
    await this.assertRestaurantAccess(booking, user);
    if (booking.status !== 'pending') {
      throw new ConflictException(
        `Only a pending booking can be confirmed (now ${booking.status})`,
      );
    }
    booking.status = 'confirmed';
    const saved = await this.bookings.save(booking);
    const restaurant = await this.restaurants.findOne({ where: { id: saved.restaurantId } });
    this.notifyBooking('booking_confirmed', saved, restaurant?.name ?? 'the restaurant');
    return saved;
  }

  /**
   * Cancel a booking — the customer who made it, or the restaurant / super
   * admin. No fee is computed in Phase 2 (no per-restaurant
   * cancellation-window field exists); the reason is recorded in the log.
   */
  async cancel(id: string, user: JwtPayload, reason: string): Promise<Booking> {
    const booking = await this.loadBooking(id);
    if (user.role === 'restaurant_admin' || user.role === 'super_admin') {
      await this.assertRestaurantAccess(booking, user);
    } else if (booking.customerId !== user.sub) {
      throw new ForbiddenException('This booking is not yours');
    }
    if (booking.status !== 'pending' && booking.status !== 'confirmed') {
      throw new ConflictException(`A ${booking.status} booking cannot be cancelled`);
    }
    booking.status = 'cancelled';
    this.logger.log(`Booking ${id} cancelled by ${user.sub} (${user.role}): ${reason}`);
    const saved = await this.bookings.save(booking);
    const restaurant = await this.restaurants.findOne({ where: { id: saved.restaurantId } });
    this.notifyBooking('booking_cancelled', saved, restaurant?.name ?? 'the restaurant');
    return saved;
  }

  /** Mark a confirmed booking as a no-show — restaurant admin or super admin. */
  async noShow(id: string, user: JwtPayload): Promise<Booking> {
    const booking = await this.loadBooking(id);
    await this.assertRestaurantAccess(booking, user);
    if (booking.status !== 'confirmed') {
      throw new ConflictException(
        `Only a confirmed booking can be marked no-show (now ${booking.status})`,
      );
    }
    booking.status = 'no-show';
    return this.bookings.save(booking);
  }

  /** Mark a confirmed booking as completed — restaurant admin or super admin. */
  async complete(id: string, user: JwtPayload): Promise<Booking> {
    const booking = await this.loadBooking(id);
    await this.assertRestaurantAccess(booking, user);
    if (booking.status !== 'confirmed') {
      throw new ConflictException(
        `Only a confirmed booking can be completed (now ${booking.status})`,
      );
    }
    booking.status = 'completed';
    return this.bookings.save(booking);
  }

  private async loadBooking(id: string): Promise<Booking> {
    const booking = await this.bookings.findOne({ where: { id } });
    if (!booking) throw new NotFoundException(`Booking ${id} not found`);
    return booking;
  }

  /** Restaurant admins act only on their own restaurant; super admin on any. */
  private async assertRestaurantAccess(booking: Booking, user: JwtPayload): Promise<void> {
    if (user.role === 'super_admin') return;
    if (user.role !== 'restaurant_admin') {
      throw new ForbiddenException(`Role '${user.role}' cannot change this booking`);
    }
    const restaurant = await this.restaurants.findOne({ where: { id: booking.restaurantId } });
    if (!restaurant || restaurant.adminUserId !== user.sub) {
      throw new ForbiddenException('This restaurant is not yours');
    }
  }

  private notifyBooking(
    template: 'booking_created' | 'booking_confirmed' | 'booking_cancelled',
    booking: Booking,
    restaurantName: string,
  ): void {
    const vars = {
      name: booking.guestName ?? 'guest',
      restaurant: restaurantName,
      date: booking.date,
      time: booking.timeSlot,
      id: booking.id,
    };
    // Confirmation + reminder go to the guest by push + WhatsApp (§3).
    for (const channel of ['push', 'whatsapp'] as const) {
      this.events.emitEvent({
        type: template,
        userId: booking.customerId,
        channel,
        template,
        vars,
        relatedBookingId: booking.id,
      });
    }
  }
}
