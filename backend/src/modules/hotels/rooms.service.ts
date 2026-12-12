import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { resolveHotelId } from '../../common/helpers/resolve-hotel';
import { sameDay } from '../../common/utils/date.util';
import { Hotel } from '../../database/entities/hotel.entity';
import { HotelBooking } from '../../database/entities/hotel-booking.entity';
import { Room } from '../../database/entities/room.entity';
import { RoomAvailability } from '../../database/entities/room-availability.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import { HotelsService } from './hotels.service';
import type {
  CreateRoomDto,
  SetAvailabilityDto,
  SetAvailabilityRangeDto,
  UpdateRoomDto,
} from './dto/room.dto';
import { computeStayPrice, datesBetween, isValidDateString } from './logic/pricing';

/** Booking statuses that hold a room type (block deleting it). */
const ACTIVE_BOOKING_STATUSES = ['pending', 'confirmed'];

function isPastDate(date: string): boolean {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const dd = String(today.getDate()).padStart(2, '0');
  return date < `${yyyy}-${mm}-${dd}`;
}

/**
 * Rooms + availability calendar — blueprint §8, §11, §18.
 *
 * - Availability is one row per (room, date): rooms_free + an optional
 *   per-date price that overrides the room's base price.
 * - A date with no row is NOT bookable (rooms_free is 0 there) — the
 *   hotel sets availability per date, the app never invents it.
 * - A room type with a pending/confirmed booking cannot be deleted.
 */
@Injectable()
export class RoomsService {
  constructor(
    @InjectRepository(Hotel)
    private readonly hotels: Repository<Hotel>,
    @InjectRepository(Room)
    private readonly rooms: Repository<Room>,
    @InjectRepository(RoomAvailability)
    private readonly availability: Repository<RoomAvailability>,
    @InjectRepository(HotelBooking)
    private readonly hotelBookings: Repository<HotelBooking>,
    private readonly hotelsService: HotelsService,
  ) {}

  /** A hotel's rooms — public for approved hotels, owner/super admin for any status. */
  async listRooms(hotelId: string, user?: JwtPayload | null): Promise<Room[]> {
    const hotel = await this.loadHotelForRead(hotelId, user);
    return this.rooms.find({ where: { hotelId: hotel.id } });
  }

  /** Add a room type — the hotel's own admin, or super admin. */
  async createRoom(hotelId: string, dto: CreateRoomDto, user: JwtPayload): Promise<Room> {
    const hotel = await this.loadHotelForWrite(hotelId, user);
    const room = this.rooms.create({
      hotelId: hotel.id,
      roomType: dto.roomType,
      sizeSqft: dto.sizeSqft,
      bedType: dto.bedType,
      maxGuests: dto.maxGuests,
      pricePerNight: dto.pricePerNight,
      // Photo URLs are plain strings; jsonb stores them as-is.
      photos: (dto.photos ?? []) as unknown as Room['photos'],
    });
    return this.rooms.save(room);
  }

  /** Update a room type — the hotel's own admin, or super admin. */
  async updateRoom(
    hotelId: string,
    roomId: string,
    dto: UpdateRoomDto,
    user: JwtPayload,
  ): Promise<Room> {
    const hotel = await this.loadHotelForWrite(hotelId, user);
    const room = await this.loadRoom(hotel.id, roomId);
    if (dto.roomType !== undefined) room.roomType = dto.roomType;
    if (dto.sizeSqft !== undefined) room.sizeSqft = dto.sizeSqft;
    if (dto.bedType !== undefined) room.bedType = dto.bedType;
    if (dto.maxGuests !== undefined) room.maxGuests = dto.maxGuests;
    if (dto.pricePerNight !== undefined) room.pricePerNight = dto.pricePerNight;
    if (dto.photos !== undefined) room.photos = dto.photos as unknown as Room['photos'];
    return this.rooms.save(room);
  }

  /** Remove a room type — blocked while a pending/confirmed booking holds it. */
  async removeRoom(hotelId: string, roomId: string, user: JwtPayload): Promise<void> {
    const hotel = await this.loadHotelForWrite(hotelId, user);
    const room = await this.loadRoom(hotel.id, roomId);
    const active = await this.hotelBookings.find({
      where: { roomId: room.id, status: In(ACTIVE_BOOKING_STATUSES) },
      take: 1,
    });
    if (active.length > 0) {
      throw new ConflictException(
        'This room type has a pending or confirmed booking and cannot be removed',
      );
    }
    await this.rooms.remove(room);
  }

  /**
   * Set availability for one date — upsert on (room_id, date), which has
   * a unique index (migration 0022). Past dates cannot be set.
   */
  async setAvailability(
    hotelId: string,
    roomId: string,
    dto: SetAvailabilityDto,
    user: JwtPayload,
  ): Promise<RoomAvailability> {
    const hotel = await this.loadHotelForWrite(hotelId, user);
    const room = await this.loadRoom(hotel.id, roomId);
    if (!isValidDateString(dto.date)) {
      throw new BadRequestException('date must be YYYY-MM-DD');
    }
    if (isPastDate(dto.date)) {
      throw new BadRequestException('Cannot set availability for a past date');
    }
    return this.upsertAvailability(room, dto.date, dto.roomsFree, dto.priceForDate);
  }

  /**
   * Set availability for a date range, inclusive — the admin Rooms
   * screen sets a whole stretch at once. Merge fix (Phase 5): the admin
   * calls this endpoint; without it the range form had no backend.
   * At most 90 days per call; past dates are rejected like single sets.
   */
  async setAvailabilityRange(
    hotelId: string,
    roomId: string,
    dto: SetAvailabilityRangeDto,
    user: JwtPayload,
  ): Promise<RoomAvailability[]> {
    const hotel = await this.loadHotelForWrite(hotelId, user);
    const room = await this.loadRoom(hotel.id, roomId);
    if (!isValidDateString(dto.from) || !isValidDateString(dto.to)) {
      throw new BadRequestException('from and to must be YYYY-MM-DD');
    }
    if (dto.to < dto.from) {
      throw new BadRequestException('to must be on or after from');
    }
    if (isPastDate(dto.from)) {
      throw new BadRequestException('Cannot set availability for a past date');
    }
    // Cap the range BEFORE datesBetween — it throws its own 90-night
    // error past MAX_NIGHTS, which would be the wrong message here.
    const dayCount =
      Math.round(
        (new Date(`${dto.to}T00:00:00Z`).getTime() - new Date(`${dto.from}T00:00:00Z`).getTime()) /
          86_400_000,
      ) + 1;
    if (dayCount > 90) {
      throw new BadRequestException('A range is at most 90 days');
    }
    // datesBetween is [from, to) — step one day past `to` for inclusive.
    const afterTo = new Date(`${dto.to}T00:00:00Z`);
    afterTo.setUTCDate(afterTo.getUTCDate() + 1);
    const end = afterTo.toISOString().slice(0, 10);
    const dates = datesBetween(dto.from, end);
    const saved: RoomAvailability[] = [];
    for (const date of dates) {
      saved.push(await this.upsertAvailability(room, date, dto.roomsFree, dto.priceForDate));
    }
    return saved;
  }

  /**
   * Price quote for a stay — the exact total before confirming (§8:
   * "nights × rate + taxes = total, shown clearly"). Merge fix
   * (Phase 5): the app's booking screen calls this before confirm and
   * refuses to compute a total itself. Same pricing as create, so the
   * quoted total always equals the booked total. 404 when the room has
   * no free room on any night.
   */
  async quoteStay(
    hotelId: string,
    roomId: string,
    checkIn: string,
    checkOut: string,
    roomsRequested: number,
    user?: JwtPayload | null,
  ): Promise<{
    nights: number;
    ratePerNight: number;
    rooms: number;
    roomTotal: number;
    taxes: number;
    totalPrice: number;
  }> {
    const hotel = await this.loadHotelForRead(hotelId, user);
    const room = await this.loadRoom(hotel.id, roomId);
    if (!Number.isInteger(roomsRequested) || roomsRequested < 1) {
      throw new BadRequestException('rooms must be at least 1');
    }
    if (!isValidDateString(checkIn) || !isValidDateString(checkOut)) {
      throw new BadRequestException('checkIn and checkOut must be YYYY-MM-DD');
    }
    if (checkOut <= checkIn) {
      throw new BadRequestException('check-out must be after check-in');
    }
    const dates = datesBetween(checkIn, checkOut);
    const rows = await this.availability.find({
      where: { roomId: room.id, date: In(dates) },
    });
    for (const date of dates) {
      const row = rows.find((a) => sameDay(a.date, date));
      if (!row || row.roomsFree < roomsRequested) {
        throw new NotFoundException('That room is not available on those dates.');
      }
    }
    const dailyRates = dates.map((date) => {
      const row = rows.find((a) => sameDay(a.date, date));
      return row?.priceForDate ?? room.pricePerNight;
    });
    const price = computeStayPrice(dailyRates, roomsRequested);
    return {
      nights: price.nights,
      // Base nightly rate for display; roomTotal is the real sum when
      // per-date prices differ (the total is what is charged).
      ratePerNight: room.pricePerNight,
      rooms: roomsRequested,
      roomTotal: price.subtotal,
      taxes: price.taxes,
      totalPrice: price.totalPrice,
    };
  }

  /** One availability row, created or updated — shared by single + range sets. */
  private async upsertAvailability(
    room: Room,
    date: string,
    roomsFree: number,
    priceForDate: number | undefined,
  ): Promise<RoomAvailability> {
    const existing = await this.availability.findOne({
      where: { roomId: room.id, date },
    });
    if (existing) {
      existing.roomsFree = roomsFree;
      existing.priceForDate = priceForDate;
      return this.availability.save(existing);
    }
    const row = this.availability.create({
      roomId: room.id,
      date,
      roomsFree,
      priceForDate,
    });
    return this.availability.save(row);
  }

  /** Availability rows for a room in [from, to] — public for approved hotels. */
  async getAvailability(
    hotelId: string,
    roomId: string,
    from: string,
    to: string,
    user?: JwtPayload | null,
  ): Promise<RoomAvailability[]> {
    const hotel = await this.loadHotelForRead(hotelId, user);
    const room = await this.loadRoom(hotel.id, roomId);
    if (!isValidDateString(from) || !isValidDateString(to) || to < from) {
      throw new BadRequestException('from and to must be YYYY-MM-DD with to >= from');
    }
    const rows = await this.availability.find({ where: { roomId: room.id } });
    return rows
      .filter((r) => r.date >= from && r.date <= to)
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  private async loadRoom(hotelId: string, roomId: string): Promise<Room> {
    const room = await this.rooms.findOne({ where: { id: roomId, hotelId } });
    if (!room) throw new NotFoundException(`Room ${roomId} not found`);
    return room;
  }

  /** Read path: 'me' resolves; non-approved hotels are hidden from strangers. */
  private async loadHotelForRead(hotelId: string, user?: JwtPayload | null): Promise<Hotel> {
    const resolvedId =
      hotelId === 'me'
        ? await resolveHotelId(this.hotels, hotelId, this.requireUser(user))
        : hotelId;
    const hotel = await this.hotels.findOne({ where: { id: resolvedId } });
    if (!hotel) throw new NotFoundException(`Hotel ${resolvedId} not found`);
    if (hotel.status !== 'approved') {
      if (!user) throw new NotFoundException(`Hotel ${resolvedId} not found`);
      if (user.role === 'super_admin') return hotel;
      if (user.role === 'hotel_admin' && hotel.adminUserId === user.sub) return hotel;
      throw new NotFoundException(`Hotel ${resolvedId} not found`);
    }
    return hotel;
  }

  /** Write path: 'me' resolves; only the hotel's own admin or super admin. */
  private async loadHotelForWrite(hotelId: string, user: JwtPayload): Promise<Hotel> {
    const resolvedId = await resolveHotelId(this.hotels, hotelId, user);
    const hotel = await this.hotels.findOne({ where: { id: resolvedId } });
    if (!hotel) throw new NotFoundException(`Hotel ${resolvedId} not found`);
    this.hotelsService.assertHotelAccess(hotel, user);
    return hotel;
  }

  private requireUser(user?: JwtPayload | null): JwtPayload {
    if (!user) {
      throw new ForbiddenException('Sign in to use "me" as the hotel');
    }
    return user;
  }
}
