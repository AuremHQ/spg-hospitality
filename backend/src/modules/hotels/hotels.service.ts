import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { parsePagination } from '../../common/utils/pagination.util';
import { sameDay } from '../../common/utils/date.util';
import { Hotel } from '../../database/entities/hotel.entity';
import { Room } from '../../database/entities/room.entity';
import { RoomAvailability } from '../../database/entities/room-availability.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import { NotificationEventBus } from '../notifications/notifications.event-bus';
import type { CreateHotelDto, UpdateHotelDto } from './dto/create-hotel.dto';
import type { ListHotelsDto } from './dto/list-hotels.dto';
import { datesBetween, isValidDateString, parseCancellationPolicy } from './logic/pricing';
import type { CancellationPolicy } from './logic/pricing';

export interface ListMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface HotelListItem {
  id: string;
  name: string;
  address: string;
  starRating: number | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  amenities: Record<string, unknown>[] | Record<string, unknown>;
  photos: Record<string, unknown>[] | Record<string, unknown>;
  status: string;
  latitude: number | null;
  longitude: number | null;
  /** Cheapest room's base price per night, null when the hotel has no rooms yet. */
  minPricePerNight: number | null;
}

export interface RoomWithAvailability {
  id: string;
  roomType: string;
  sizeSqft: number | null;
  bedType: string | null;
  maxGuests: number;
  pricePerNight: number;
  photos: Record<string, unknown>[] | Record<string, unknown>;
  /** One row per requested date, when dates were given; else omitted. */
  availability?: Array<{ date: string; roomsFree: number; priceForDate: number | null }>;
}

export interface HotelDetail extends Omit<HotelListItem, 'minPricePerNight'> {
  policies: Record<string, unknown>[] | Record<string, unknown> | null;
  /** The hotel's cancellation rule, read out of policies (shown before booking, §8). */
  cancellationPolicy: CancellationPolicy;
  rooms: RoomWithAvailability[];
}

function toNumberOrNull(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  const n = typeof raw === 'number' ? raw : parseFloat(raw);
  return Number.isFinite(n) ? n : null;
}

/**
 * Amenities is jsonb and arrives in two shapes: an object of flags
 * ({ wifi: true, pool: true }) or a list of names (["wifi", "pool"]).
 * A filter matches when the named amenity is present and truthy.
 */
export function hasAmenity(raw: unknown, amenity: string): boolean {
  const want = amenity.toLowerCase();
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return Object.entries(raw as Record<string, unknown>).some(
      ([key, value]) => key.toLowerCase() === want && value === true,
    );
  }
  if (Array.isArray(raw)) {
    return raw.some((entry) => {
      if (typeof entry === 'string') return entry.toLowerCase() === want;
      if (entry && typeof entry === 'object') {
        return Object.entries(entry as Record<string, unknown>).some(
          ([key, value]) =>
            (key.toLowerCase() === want && value === true) ||
            (typeof value === 'string' && value.toLowerCase() === want),
        );
      }
      return false;
    });
  }
  return false;
}

/**
 * Hotels — blueprint §8, §11, §18.
 *
 * - Customers see approved hotels only; a hotel admin sees their own
 *   listing (any status) through /hotels/me; super admin sees all.
 * - A hotel admin owns exactly one listing (same rule as restaurants):
 *   creating a second listing is a 409.
 * - Approve/reject is super admin only; approval notifies the hotel admin.
 */
@Injectable()
export class HotelsService {
  private readonly logger = new Logger(HotelsService.name);

  constructor(
    @InjectRepository(Hotel)
    private readonly hotels: Repository<Hotel>,
    @InjectRepository(Room)
    private readonly rooms: Repository<Room>,
    @InjectRepository(RoomAvailability)
    private readonly availability: Repository<RoomAvailability>,
    private readonly events: NotificationEventBus,
  ) {}

  /** Public listing — approved hotels only (blueprint §8). */
  async listHotels(query: ListHotelsDto): Promise<{ items: HotelListItem[]; meta: ListMeta }> {
    const { page, limit } = parsePagination({ page: query.page, limit: query.limit });
    const hotels = await this.hotels.find({ where: { status: 'approved' } });
    const ids = hotels.map((h) => h.id);
    const rooms = ids.length > 0 ? await this.rooms.find({ where: { hotelId: In(ids) } }) : [];

    let items: HotelListItem[] = hotels.map((h) => ({
      id: h.id,
      name: h.name,
      address: h.address,
      starRating: h.starRating ?? null,
      checkInTime: h.checkInTime ?? null,
      checkOutTime: h.checkOutTime ?? null,
      amenities: h.amenities,
      photos: h.photos,
      status: h.status,
      latitude: toNumberOrNull(h.latitude),
      longitude: toNumberOrNull(h.longitude),
      minPricePerNight: minRoomPrice(rooms.filter((r) => r.hotelId === h.id)),
    }));

    if (query.q) {
      const q = query.q.toLowerCase();
      items = items.filter(
        (i) => i.name.toLowerCase().includes(q) || i.address.toLowerCase().includes(q),
      );
    }
    if (query.city || query.area) {
      // Merge fix (Phase 5): `city` is the app's name for `area`
      // (blueprint §8: "city/area"). City wins when both are given.
      const area = (query.city ?? (query.area as string)).toLowerCase();
      items = items.filter((i) => i.address.toLowerCase().includes(area));
    }
    if (query.minStars !== undefined) {
      items = items.filter((i) => (i.starRating ?? 0) >= (query.minStars as number));
    }
    if (query.amenity) {
      items = items.filter((i) => hasAmenity(i.amenities, query.amenity as string));
    }

    // Merge fix (Phase 5): the app searches with dates + party size, so
    // the list keeps only hotels that can actually host the stay — a
    // room type that fits the party AND has a free room on every night.
    // A date with no availability row is not bookable (rooms_free is 0
    // there). Pending holds are not subtracted here; the create-time
    // guard is the real protection, and a 409 is handled by the app.
    if (query.guests !== undefined || query.checkIn !== undefined || query.checkOut !== undefined) {
      let dates: string[] = [];
      if (query.checkIn !== undefined || query.checkOut !== undefined) {
        if (
          !query.checkIn ||
          !query.checkOut ||
          !isValidDateString(query.checkIn) ||
          !isValidDateString(query.checkOut)
        ) {
          throw new BadRequestException('checkIn and checkOut must both be YYYY-MM-DD');
        }
        if (query.checkOut <= query.checkIn) {
          throw new BadRequestException('check-out must be after check-in');
        }
        dates = datesBetween(query.checkIn, query.checkOut);
      }
      const roomIds = rooms.map((r) => r.id);
      const rows =
        dates.length > 0 && roomIds.length > 0
          ? await this.availability.find({ where: { roomId: In(roomIds), date: In(dates) } })
          : [];
      const guests = query.guests;
      items = items.filter((item) => {
        const hotelRooms = rooms.filter((r) => r.hotelId === item.id);
        return hotelRooms.some((room) => {
          if (guests !== undefined && room.maxGuests < guests) return false;
          if (dates.length === 0) return true;
          return dates.every((date) => {
            const row = rows.find((a) => a.roomId === room.id && sameDay(a.date, date));
            return (row?.roomsFree ?? 0) >= 1;
          });
        });
      });
    }

    if (query.sort === 'name') {
      items = [...items].sort((a, b) => a.name.localeCompare(b.name));
    } else if (query.sort === 'price') {
      items = [...items].sort(
        (a, b) =>
          (a.minPricePerNight ?? Number.MAX_SAFE_INTEGER) -
          (b.minPricePerNight ?? Number.MAX_SAFE_INTEGER),
      );
    } else {
      // Default and 'rating': highest rated first, unrated last.
      items = [...items].sort((a, b) => (b.starRating ?? -1) - (a.starRating ?? -1));
    }

    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const start = (page - 1) * limit;
    return { items: items.slice(start, start + limit), meta: { page, limit, total, totalPages } };
  }

  /**
   * One hotel with its rooms. With checkIn/checkOut given, each room
   * carries its availability rows for those dates (the booking screen
   * needs them to show "only dates with rooms available", §8).
   * Non-approved hotels are visible only to their own admin / super admin.
   */
  async getHotelDetail(
    id: string,
    checkIn?: string,
    checkOut?: string,
    user?: JwtPayload | null,
  ): Promise<HotelDetail> {
    const hotel = await this.hotels.findOne({ where: { id } });
    if (!hotel) throw new NotFoundException(`Hotel ${id} not found`);
    if (hotel.status !== 'approved') {
      this.assertCanSeeUnapproved(hotel, user);
    }
    let dates: string[] = [];
    if (checkIn !== undefined || checkOut !== undefined) {
      if (!checkIn || !checkOut || !isValidDateString(checkIn) || !isValidDateString(checkOut)) {
        throw new BadRequestException('checkIn and checkOut must both be YYYY-MM-DD');
      }
      dates = datesBetween(checkIn, checkOut);
    }
    const rooms = await this.rooms.find({ where: { hotelId: id } });
    const roomIds = rooms.map((r) => r.id);
    const rows =
      roomIds.length > 0 && dates.length > 0
        ? await this.availability.find({ where: { roomId: In(roomIds), date: In(dates) } })
        : [];
    return {
      id: hotel.id,
      name: hotel.name,
      address: hotel.address,
      starRating: hotel.starRating ?? null,
      checkInTime: hotel.checkInTime ?? null,
      checkOutTime: hotel.checkOutTime ?? null,
      amenities: hotel.amenities,
      photos: hotel.photos,
      status: hotel.status,
      latitude: toNumberOrNull(hotel.latitude),
      longitude: toNumberOrNull(hotel.longitude),
      policies: hotel.policies ?? null,
      cancellationPolicy: parseCancellationPolicy(hotel.policies),
      rooms: rooms.map((r) => ({
        id: r.id,
        roomType: r.roomType,
        sizeSqft: r.sizeSqft ?? null,
        bedType: r.bedType ?? null,
        maxGuests: r.maxGuests,
        pricePerNight: r.pricePerNight,
        photos: r.photos,
        availability:
          dates.length > 0
            ? dates.map((date) => {
                const row = rows.find((a) => a.roomId === r.id && sameDay(a.date, date));
                return {
                  date,
                  roomsFree: row?.roomsFree ?? 0,
                  priceForDate: row?.priceForDate ?? null,
                };
              })
            : undefined,
      })),
    };
  }

  /** The caller's own hotel (hotel_admin) — used by /hotels/me. */
  async getMine(user: JwtPayload): Promise<Hotel> {
    const hotel = await this.hotels.findOne({ where: { adminUserId: user.sub } });
    if (!hotel) throw new NotFoundException('No hotel is assigned to this admin');
    return hotel;
  }

  /** Create a listing — hotel_admin only, one listing per admin, starts pending. */
  async create(dto: CreateHotelDto, user: JwtPayload): Promise<Hotel> {
    const existing = await this.hotels.findOne({ where: { adminUserId: user.sub } });
    if (existing) {
      throw new ConflictException('This admin already has a hotel listing');
    }
    const hotel = this.hotels.create({
      name: dto.name,
      address: dto.address,
      latitude: dto.latitude !== undefined ? String(dto.latitude) : undefined,
      longitude: dto.longitude !== undefined ? String(dto.longitude) : undefined,
      starRating: dto.starRating,
      checkInTime: dto.checkInTime,
      checkOutTime: dto.checkOutTime,
      amenities: dto.amenities ?? [],
      policies: dto.policies,
      // Photo URLs are plain strings; jsonb stores them as-is.
      photos: (dto.photos ?? []) as unknown as Hotel['photos'],
      status: 'pending',
      adminUserId: user.sub,
    });
    return this.hotels.save(hotel);
  }

  /** Update a listing — its own hotel admin, or super admin. Never changes status. */
  async update(id: string, dto: UpdateHotelDto, user: JwtPayload): Promise<Hotel> {
    const hotel = await this.loadHotel(id);
    this.assertHotelAccess(hotel, user);
    if (dto.name !== undefined) hotel.name = dto.name;
    if (dto.address !== undefined) hotel.address = dto.address;
    if (dto.latitude !== undefined) hotel.latitude = String(dto.latitude);
    if (dto.longitude !== undefined) hotel.longitude = String(dto.longitude);
    if (dto.starRating !== undefined) hotel.starRating = dto.starRating;
    if (dto.checkInTime !== undefined) hotel.checkInTime = dto.checkInTime;
    if (dto.checkOutTime !== undefined) hotel.checkOutTime = dto.checkOutTime;
    if (dto.amenities !== undefined) hotel.amenities = dto.amenities;
    if (dto.policies !== undefined) hotel.policies = dto.policies;
    if (dto.photos !== undefined) hotel.photos = dto.photos as unknown as Hotel['photos'];
    return this.hotels.save(hotel);
  }

  /** Approve a listing — super admin only (enforced by the controller guard). */
  async approve(id: string): Promise<Hotel> {
    const hotel = await this.loadHotel(id);
    hotel.status = 'approved';
    const saved = await this.hotels.save(hotel);
    if (hotel.adminUserId) {
      this.events.emitEvent({
        type: 'listing_approved',
        userId: hotel.adminUserId,
        channel: 'push',
        template: 'listing_approved',
        vars: { name: hotel.name },
      });
    }
    return saved;
  }

  /** Reject a listing — super admin only (enforced by the controller guard). */
  async reject(id: string, reason: string): Promise<Hotel> {
    const hotel = await this.loadHotel(id);
    this.logger.log(`Hotel ${id} rejected: ${reason}`);
    hotel.status = 'rejected';
    return this.hotels.save(hotel);
  }

  /** Admin list — super admin only (enforced by the controller guard). */
  async listForAdmin(status?: string): Promise<Hotel[]> {
    return this.hotels.find({
      where: status ? { status } : {},
      order: { name: 'ASC' },
    });
  }

  async loadHotel(id: string): Promise<Hotel> {
    const hotel = await this.hotels.findOne({ where: { id } });
    if (!hotel) throw new NotFoundException(`Hotel ${id} not found`);
    return hotel;
  }

  /** Hotel admins act only on their own hotel; super admin on any. */
  assertHotelAccess(hotel: Hotel, user: JwtPayload): void {
    if (user.role === 'super_admin') return;
    if (user.role !== 'hotel_admin') {
      throw new ForbiddenException(`Role '${user.role}' cannot change this hotel`);
    }
    if (hotel.adminUserId !== user.sub) {
      throw new ForbiddenException('This hotel is not yours');
    }
  }

  private assertCanSeeUnapproved(hotel: Hotel, user?: JwtPayload | null): void {
    if (!user) throw new NotFoundException(`Hotel ${hotel.id} not found`);
    if (user.role === 'super_admin') return;
    if (user.role === 'hotel_admin' && hotel.adminUserId === user.sub) return;
    throw new NotFoundException(`Hotel ${hotel.id} not found`);
  }
}

function minRoomPrice(rooms: Room[]): number | null {
  if (rooms.length === 0) return null;
  return Math.min(...rooms.map((r) => r.pricePerNight));
}
