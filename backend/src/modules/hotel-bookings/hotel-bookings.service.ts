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
import { resolveHotelId } from '../../common/helpers/resolve-hotel';
import { sameDay } from '../../common/utils/date.util';
import { Hotel } from '../../database/entities/hotel.entity';
import { HotelBooking } from '../../database/entities/hotel-booking.entity';
import { Room } from '../../database/entities/room.entity';
import { RoomAvailability } from '../../database/entities/room-availability.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import { NotificationEventBus } from '../notifications/notifications.event-bus';
import { HotelsService } from '../hotels/hotels.service';
import {
  cancellationOutcome,
  computeStayPrice,
  datesBetween,
  formatCancellationPolicy,
  isValidDateString,
  parseCancellationPolicy,
} from '../hotels/logic/pricing';
import type { CancellationResult, StayPrice } from '../hotels/logic/pricing';
import type { CancelHotelBookingDto, CreateHotelBookingDto } from './dto/create-hotel-booking.dto';

/**
 * Payment route for hotel bookings (blueprint §8, §16 Q1 — OPEN QUESTION).
 * Option A (QR-direct, same as restaurants) is assumed until Teji picks
 * B (app payment gateway). The customer pays the hotel directly by
 * scanning the hotel's QR; the app only records the payment (§6 flow).
 */
export const HOTEL_PAYMENT_ROUTE = 'qr-direct';

export interface HotelBookingPrice extends StayPrice {
  /** The nightly rate used for each date (per-date price when set, else base price). */
  nightlyRates: number[];
}

export interface HotelBookingWithPrice {
  booking: HotelBookingView;
  price: HotelBookingPrice;
}

/**
 * A booking plus the display extras the app + admin read straight off
 * the booking (same kind as `restaurantName` on table bookings):
 * hotel name, room type, and the cancellation policy as a plain line.
 * Merge fix (Phase 5): both clients render these from the payload and
 * show "not recorded" fallbacks without them.
 */
export interface HotelBookingView extends HotelBooking {
  hotelName?: string | null;
  roomType?: string | null;
  cancellationPolicy?: string | null;
}

export interface CancelledHotelBooking {
  booking: HotelBookingView;
  /** What cancelling now means under the hotel's policy (shown before booking, §8). */
  cancellation: CancellationResult;
}

function isPastDate(date: string): boolean {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const dd = String(today.getDate()).padStart(2, '0');
  return date < `${yyyy}-${mm}-${dd}`;
}

/**
 * Hotel bookings — blueprint §8, §11, §18.
 *
 * Double-booking guard (mirrors the restaurant slot-lock, §18):
 * - Create checks room_availability.rooms_free for EVERY date in
 *   [check_in, check_out) AND the rooms already held by overlapping
 *   pending bookings (confirmed bookings already decremented rooms_free
 *   at confirm time, so they are counted in it).
 * - Confirm runs in a DB transaction with a pessimistic lock on the
 *   availability rows, re-checks, then decrements rooms_free.
 * - Cancel restores rooms_free when the booking was confirmed.
 * - The total price is frozen on the booking at create time
 *   (nights × nightly rate + taxes); later price changes never move it.
 */
@Injectable()
export class HotelBookingsService {
  private readonly logger = new Logger(HotelBookingsService.name);

  constructor(
    @InjectRepository(HotelBooking)
    private readonly hotelBookings: Repository<HotelBooking>,
    @InjectRepository(Hotel)
    private readonly hotels: Repository<Hotel>,
    @InjectRepository(Room)
    private readonly rooms: Repository<Room>,
    @InjectRepository(RoomAvailability)
    private readonly availability: Repository<RoomAvailability>,
    private readonly dataSource: DataSource,
    private readonly events: NotificationEventBus,
    private readonly hotelsService: HotelsService,
  ) {}

  /**
   * Create a hotel booking — status pending, price frozen, payment route
   * qr-direct. The hotel must be approved and the room must have free
   * rooms on every night of the stay.
   */
  /**
   * `bookedFor` is set only by the driver/guide book-for-guest flow
   * (TripsService) — it records the channel and who booked for whom.
   * A direct customer booking leaves the channel unset (direct).
   */
  async create(
    dto: CreateHotelBookingDto,
    user: JwtPayload,
    bookedFor?: {
      channel: 'with_driver' | 'with_guide' | 'company';
      driverId?: string;
      guideId?: string;
    },
  ): Promise<HotelBookingWithPrice> {
    this.validateDates(dto.checkIn, dto.checkOut);
    const roomsRequested = dto.rooms ?? 1;
    const hotel = await this.hotels.findOne({ where: { id: dto.hotelId } });
    if (!hotel) throw new NotFoundException(`Hotel ${dto.hotelId} not found`);
    if (hotel.status !== 'approved') {
      throw new BadRequestException('This hotel is not taking bookings yet');
    }
    const room = await this.rooms.findOne({ where: { id: dto.roomId, hotelId: hotel.id } });
    if (!room) throw new NotFoundException(`Room ${dto.roomId} not found`);
    if (dto.guests > room.maxGuests * roomsRequested) {
      throw new BadRequestException(
        `This room type fits at most ${room.maxGuests} guests per room (${room.maxGuests * roomsRequested} for ${roomsRequested} room(s))`,
      );
    }

    const dates = datesBetween(dto.checkIn, dto.checkOut);
    const rows = await this.availability.find({
      where: { roomId: room.id, date: In(dates) },
    });
    const nightlyRates = this.nightlyRatesFor(dates, rows, room);
    const price = { ...computeStayPrice(nightlyRates, roomsRequested), nightlyRates };
    await this.assertRoomsFree(room.id, dates, rows, roomsRequested, null);

    const booking = this.hotelBookings.create({
      customerId: user.sub,
      hotelId: hotel.id,
      roomId: room.id,
      checkIn: dto.checkIn,
      checkOut: dto.checkOut,
      guests: dto.guests,
      rooms: roomsRequested,
      totalPrice: price.totalPrice,
      status: 'pending',
      paymentRoute: HOTEL_PAYMENT_ROUTE,
      bookingChannel: bookedFor?.channel,
      driverId: bookedFor?.driverId,
      guideId: bookedFor?.guideId,
      guestName: dto.guestName,
      guestPhone: dto.guestPhone,
    });
    const saved = await this.hotelBookings.save(booking);
    this.notify('hotel_booking_created', saved, hotel, user.sub);
    if (hotel.adminUserId) {
      this.notify('hotel_booking_created', saved, hotel, hotel.adminUserId);
    }
    return { booking: await this.enrichBooking(saved), price };
  }

  /** The caller's own hotel bookings, newest first. */
  async listMine(userId: string): Promise<HotelBookingView[]> {
    const bookings = await this.hotelBookings.find({
      where: { customerId: userId },
      order: { createdAt: 'DESC' },
    });
    return this.enrichBookings(bookings);
  }

  /** A hotel's bookings — its own admin (via 'me' or id), or super admin. */
  async listForHotel(hotelId: string, user: JwtPayload): Promise<HotelBookingView[]> {
    const resolvedId = await resolveHotelId(this.hotels, hotelId, user);
    const hotel = await this.hotels.findOne({ where: { id: resolvedId } });
    if (!hotel) throw new NotFoundException(`Hotel ${resolvedId} not found`);
    this.hotelsService.assertHotelAccess(hotel, user);
    const bookings = await this.hotelBookings.find({
      where: { hotelId: hotel.id },
      order: { checkIn: 'ASC', createdAt: 'ASC' },
    });
    return this.enrichBookings(bookings);
  }

  /** One booking — its customer, the hotel's own admin, or super admin. */
  async getOne(id: string, user: JwtPayload): Promise<HotelBookingWithPrice> {
    const booking = await this.loadBooking(id);
    await this.assertBookingAccess(booking, user);
    const room = await this.rooms.findOne({ where: { id: booking.roomId } });
    const dates = datesBetween(booking.checkIn, booking.checkOut);
    const rows = room
      ? await this.availability.find({ where: { roomId: room.id, date: In(dates) } })
      : [];
    // The frozen total is the truth; the nightly breakdown is shown for
    // the receipt. If availability rows moved since booking, the stored
    // total still stands — only the breakdown may differ.
    const nightlyRates = room ? this.nightlyRatesFor(dates, rows, room) : [];
    const price =
      nightlyRates.length > 0
        ? { ...computeStayPrice(nightlyRates, booking.rooms), nightlyRates }
        : {
            nights: dates.length,
            subtotal: booking.totalPrice,
            taxes: 0,
            totalPrice: booking.totalPrice,
            nightlyRates,
          };
    return { booking: await this.enrichBooking(booking), price };
  }

  /**
   * Confirm a pending booking — hotel admin (own hotel) or super admin.
   * Transactional: pessimistic-lock the availability rows, re-check free
   * rooms (another pending booking may have been confirmed first), then
   * decrement rooms_free for every night.
   */
  async confirm(id: string, user: JwtPayload): Promise<HotelBooking> {
    const booking = await this.loadBooking(id);
    await this.assertHotelAccess(booking, user);
    if (booking.status !== 'pending') {
      throw new ConflictException(
        `Only a pending booking can be confirmed (now ${booking.status})`,
      );
    }
    const dates = datesBetween(booking.checkIn, booking.checkOut);
    await this.dataSource.transaction(async (manager) => {
      const availabilityRepo = manager.getRepository(RoomAvailability);
      const bookingsRepo = manager.getRepository(HotelBooking);
      // Pessimistic lock on this room's rows for the stay, so two
      // concurrent confirms cannot both decrement the same free rooms.
      const rows = await availabilityRepo.find({
        where: { roomId: booking.roomId, date: In(dates) },
        lock: { mode: 'pessimistic_write' },
      });
      await this.assertRoomsFree(
        booking.roomId,
        dates,
        rows,
        booking.rooms,
        booking.id,
        bookingsRepo,
      );
      for (const row of rows) {
        row.roomsFree -= booking.rooms;
        await availabilityRepo.save(row);
      }
      booking.status = 'confirmed';
      await bookingsRepo.save(booking);
    });
    const saved = await this.loadBooking(id);
    const hotel = await this.hotels.findOne({ where: { id: saved.hotelId } });
    if (hotel) this.notify('hotel_booking_confirmed', saved, hotel, saved.customerId);
    return this.enrichBooking(saved);
  }

  /**
   * Cancel a booking — the customer who made it, or the hotel / super
   * admin. A confirmed booking's rooms are restored to availability.
   * The response carries the cancellation outcome under the hotel's
   * policy (free / partial / no-refund).
   */
  async cancel(
    id: string,
    user: JwtPayload,
    dto: CancelHotelBookingDto,
  ): Promise<CancelledHotelBooking> {
    const booking = await this.loadBooking(id);
    if (user.role === 'hotel_admin' || user.role === 'super_admin') {
      await this.assertHotelAccess(booking, user);
    } else if (booking.customerId !== user.sub) {
      throw new ForbiddenException('This booking is not yours');
    }
    if (booking.status !== 'pending' && booking.status !== 'confirmed') {
      throw new ConflictException(`A ${booking.status} booking cannot be cancelled`);
    }
    const hotel = await this.hotels.findOne({ where: { id: booking.hotelId } });
    const cancellation = cancellationOutcome(
      parseCancellationPolicy(hotel?.policies),
      booking.checkIn,
    );
    const wasConfirmed = booking.status === 'confirmed';
    if (wasConfirmed) {
      const dates = datesBetween(booking.checkIn, booking.checkOut);
      await this.dataSource.transaction(async (manager) => {
        const availabilityRepo = manager.getRepository(RoomAvailability);
        const bookingsRepo = manager.getRepository(HotelBooking);
        const rows = await availabilityRepo.find({
          where: { roomId: booking.roomId, date: In(dates) },
          lock: { mode: 'pessimistic_write' },
        });
        for (const row of rows) {
          row.roomsFree += booking.rooms;
          await availabilityRepo.save(row);
        }
        booking.status = 'cancelled';
        await bookingsRepo.save(booking);
      });
    } else {
      booking.status = 'cancelled';
      await this.hotelBookings.save(booking);
    }
    this.logger.log(
      `Hotel booking ${id} cancelled by ${user.sub} (${user.role}): ${dto.reason} — outcome ${cancellation.outcome}`,
    );
    const saved = await this.loadBooking(id);
    if (hotel) {
      this.notify('hotel_booking_cancelled', saved, hotel, saved.customerId);
      if (hotel.adminUserId) {
        this.notify('hotel_booking_cancelled', saved, hotel, hotel.adminUserId);
      }
    }
    return { booking: await this.enrichBooking(saved), cancellation };
  }

  /** Mark a confirmed booking as a no-show — hotel admin or super admin. */
  async noShow(id: string, user: JwtPayload): Promise<HotelBookingView> {
    const booking = await this.loadBooking(id);
    await this.assertHotelAccess(booking, user);
    if (booking.status !== 'confirmed') {
      throw new ConflictException(
        `Only a confirmed booking can be marked no-show (now ${booking.status})`,
      );
    }
    booking.status = 'no-show';
    return this.enrichBooking(await this.hotelBookings.save(booking));
  }

  /** Mark a confirmed booking as completed — hotel admin or super admin. */
  async complete(id: string, user: JwtPayload): Promise<HotelBookingView> {
    const booking = await this.loadBooking(id);
    await this.assertHotelAccess(booking, user);
    if (booking.status !== 'confirmed') {
      throw new ConflictException(
        `Only a confirmed booking can be completed (now ${booking.status})`,
      );
    }
    booking.status = 'completed';
    const saved = await this.hotelBookings.save(booking);
    const hotel = await this.hotels.findOne({ where: { id: saved.hotelId } });
    if (hotel) this.notify('hotel_review_request', saved, hotel, saved.customerId);
    return this.enrichBooking(saved);
  }

  /**
   * Display extras for booking payloads (merge fix, Phase 5): the app
   * and admin read hotelName / roomType / cancellationPolicy straight
   * off the booking. Batch-loaded so lists stay at 2 extra queries.
   */
  private async enrichBookings(bookings: HotelBooking[]): Promise<HotelBookingView[]> {
    if (bookings.length === 0) return [];
    const hotelIds = [...new Set(bookings.map((b) => b.hotelId))];
    const roomIds = [...new Set(bookings.map((b) => b.roomId))];
    // `?? []`: a real repository always returns an array; the fallback
    // only guards callers whose repo stub returns nothing.
    const hotels = (await this.hotels.find({ where: { id: In(hotelIds) } })) ?? [];
    const rooms = (await this.rooms.find({ where: { id: In(roomIds) } })) ?? [];
    const hotelById = new Map(hotels.map((h) => [h.id, h]));
    const roomById = new Map(rooms.map((r) => [r.id, r]));
    return bookings.map((booking) => {
      const hotel = hotelById.get(booking.hotelId);
      const room = roomById.get(booking.roomId);
      const view = booking as HotelBookingView;
      view.hotelName = hotel?.name ?? null;
      view.roomType = room?.roomType ?? null;
      view.cancellationPolicy = hotel
        ? formatCancellationPolicy(parseCancellationPolicy(hotel.policies))
        : null;
      return view;
    });
  }

  private async enrichBooking(booking: HotelBooking): Promise<HotelBookingView> {
    return (await this.enrichBookings([booking]))[0];
  }

  private validateDates(checkIn: string, checkOut: string): void {
    if (!isValidDateString(checkIn) || !isValidDateString(checkOut)) {
      throw new BadRequestException('checkIn and checkOut must be YYYY-MM-DD');
    }
    if (isPastDate(checkIn)) {
      throw new BadRequestException('Cannot book a check-in date in the past');
    }
    if (checkOut <= checkIn) {
      throw new BadRequestException('checkOut must be after checkIn');
    }
  }

  /**
   * Nightly rate per date: the per-date price when the hotel set one,
   * else the room's base price. A date with NO availability row is not
   * bookable at any price — the guard below rejects the booking.
   */
  private nightlyRatesFor(dates: string[], rows: RoomAvailability[], room: Room): number[] {
    return dates.map((date) => {
      const row = rows.find((r) => sameDay(r.date, date));
      return row?.priceForDate ?? room.pricePerNight;
    });
  }

  /**
   * The availability guard. Every date in the stay must have an
   * availability row with enough free rooms AFTER subtracting the rooms
   * already held by other overlapping PENDING bookings (confirmed
   * bookings already decremented rooms_free at confirm time).
   * `excludeBookingId` is the booking being confirmed — its own pending
   * hold is not counted against itself.
   */
  private async assertRoomsFree(
    roomId: string,
    dates: string[],
    rows: RoomAvailability[],
    roomsRequested: number,
    excludeBookingId: string | null,
    bookingsRepo?: Repository<HotelBooking>,
  ): Promise<void> {
    const repo = bookingsRepo ?? this.hotelBookings;
    for (const date of dates) {
      const row = rows.find((r) => sameDay(r.date, date));
      if (!row) {
        throw new ConflictException(`No rooms available on ${date}`);
      }
      const overlapping = await repo.find({
        where: { roomId, status: 'pending' },
      });
      const heldByOthers = overlapping
        .filter((b) => b.id !== excludeBookingId && b.checkIn <= date && date < b.checkOut)
        .reduce((sum, b) => sum + b.rooms, 0);
      if (row.roomsFree - heldByOthers < roomsRequested) {
        throw new ConflictException(
          `Only ${Math.max(0, row.roomsFree - heldByOthers)} room(s) free on ${date}`,
        );
      }
    }
  }

  private async loadBooking(id: string): Promise<HotelBooking> {
    const booking = await this.hotelBookings.findOne({ where: { id } });
    if (!booking) throw new NotFoundException(`Hotel booking ${id} not found`);
    return booking;
  }

  /** Hotel admins act only on their own hotel; super admin on any. */
  private async assertHotelAccess(booking: HotelBooking, user: JwtPayload): Promise<void> {
    if (user.role === 'super_admin') return;
    if (user.role !== 'hotel_admin') {
      throw new ForbiddenException(`Role '${user.role}' cannot change this booking`);
    }
    const hotel = await this.hotels.findOne({ where: { id: booking.hotelId } });
    if (!hotel || hotel.adminUserId !== user.sub) {
      throw new ForbiddenException('This hotel is not yours');
    }
  }

  /** The booking's customer, the hotel's own admin, or super admin. */
  private async assertBookingAccess(booking: HotelBooking, user: JwtPayload): Promise<void> {
    if (user.role === 'super_admin') return;
    if (booking.customerId === user.sub) return;
    if (user.role === 'hotel_admin') {
      const hotel = await this.hotels.findOne({ where: { id: booking.hotelId } });
      if (hotel?.adminUserId === user.sub) return;
    }
    throw new ForbiddenException('This booking is not yours');
  }

  private notify(
    template:
      | 'hotel_booking_created'
      | 'hotel_booking_confirmed'
      | 'hotel_booking_cancelled'
      | 'hotel_review_request',
    booking: HotelBooking,
    hotel: Hotel,
    userId: string,
  ): void {
    // Confirmation + reminder go to the guest by push + WhatsApp (§3, §9).
    for (const channel of ['push', 'whatsapp'] as const) {
      this.events.emitEvent({
        type: template,
        userId,
        channel,
        template,
        vars: {
          name: 'guest',
          hotel: hotel.name,
          checkIn: booking.checkIn,
          checkOut: booking.checkOut,
          id: booking.id,
        },
        relatedBookingId: booking.id,
      });
    }
  }
}
