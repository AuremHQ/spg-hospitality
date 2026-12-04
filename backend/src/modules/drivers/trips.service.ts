import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { parsePagination } from '../../common/utils/pagination.util';
import { Driver } from '../../database/entities/driver.entity';
import { DriverGuideBooking } from '../../database/entities/driver-guide-booking.entity';
import { Guide } from '../../database/entities/guide.entity';
import { Review } from '../../database/entities/review.entity';
import { TripLocation } from '../../database/entities/trip-location.entity';
import { TripSosEvent } from '../../database/entities/trip-sos-event.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import type { CreateBookingDto } from '../bookings/dto/create-booking.dto';
import { BookingsService } from '../bookings/bookings.service';
import { CommissionsService } from '../commissions/commissions.service';
import type { CreateHotelBookingDto } from '../hotel-bookings/dto/create-hotel-booking.dto';
import { HotelBookingsService } from '../hotel-bookings/hotel-bookings.service';
import { NotificationEventBus } from '../notifications/notifications.event-bus';
import type {
  CancelTripDto,
  CreateTripDto,
  RaiseSosDto,
  RateTripDto,
  ShareLocationDto,
} from './dto/driver.dto';

/**
 * Driver/guide trips (dg bookings) — blueprint §7, §11.
 *
 * - A trip records a driver/guide taking a guest somewhere: date, time,
 *   pickup/drop (drivers) or area/duration (guides), price set by the
 *   driver/guide. The customer does NOT hire a driver/guide as a
 *   separate in-app service (Journey C removed) — the trip is the
 *   record of the driver/guide bringing the guest.
 * - New trips need a verified, active profile; a driver whose vehicle
 *   insurance has lapsed (or was never recorded) cannot take new trips.
 * - Status machine: pending → assigned → en_route → arrived →
 *   completed; any live status → cancelled.
 * - Completing a trip records the Model A commission (a % of the
 *   driver/guide's own fee, never the food bill) and counts the trip.
 * - Cancelling as the driver/guide counts against the profile;
 *   suspension itself is a super-admin action.
 * - Live location is consent-gated and stored minimally; SOS is
 *   recorded and emitted on the notification bus.
 * - Ratings reuse the reviews flow (review.driver_id / guide_id) —
 *   there is no second ratings table.
 *
 * Notification note: there are no trip templates in
 * notifications/templates.ts yet (that file is outside this lane), so
 * trip events use the generic `test_notification` template with a full
 * message until dedicated trip templates land.
 */

export const TRIP_STATUSES = [
  'pending',
  'assigned',
  'en_route',
  'arrived',
  'completed',
  'cancelled',
] as const;

/** Allowed next statuses from each live status. */
const NEXT_STATUS: Record<string, string[]> = {
  pending: ['assigned', 'cancelled'],
  assigned: ['en_route', 'cancelled'],
  en_route: ['arrived', 'cancelled'],
  arrived: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

/** Statuses in which live location may be shared. */
const LIVE_STATUSES = ['assigned', 'en_route', 'arrived'];

/** Today's calendar date as YYYY-MM-DD, via UTC getters (timezone-safe). */
export function todayUtc(now = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${now.getUTCFullYear()}-${pad(now.getUTCMonth() + 1)}-${pad(now.getUTCDate())}`;
}

function isValidDateString(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

export interface TripList {
  items: DriverGuideBooking[];
  meta: { total: number; page: number; limit: number };
}

export interface LatestLocation {
  lat: string;
  lng: string;
  recordedAt: Date;
}

@Injectable()
export class TripsService {
  constructor(
    @InjectRepository(DriverGuideBooking)
    private readonly trips: Repository<DriverGuideBooking>,
    @InjectRepository(Driver)
    private readonly drivers: Repository<Driver>,
    @InjectRepository(Guide)
    private readonly guides: Repository<Guide>,
    @InjectRepository(Review)
    private readonly reviews: Repository<Review>,
    @InjectRepository(TripLocation)
    private readonly locations: Repository<TripLocation>,
    @InjectRepository(TripSosEvent)
    private readonly sosEvents: Repository<TripSosEvent>,
    private readonly commissions: CommissionsService,
    private readonly bookings: BookingsService,
    private readonly hotelBookings: HotelBookingsService,
    private readonly events: NotificationEventBus,
  ) {}

  // ---- Create ----

  async createTrip(
    dto: CreateTripDto,
    user: JwtPayload,
    now = new Date(),
  ): Promise<DriverGuideBooking> {
    if (!isValidDateString(dto.date)) throw new BadRequestException('date must be YYYY-MM-DD');
    if (dto.date < todayUtc(now)) throw new BadRequestException('Cannot book a trip in the past');
    if (dto.type === 'driver') {
      if (!dto.driverId || dto.guideId) {
        throw new BadRequestException('A driver trip needs exactly one driverId');
      }
      if (!dto.pickupPoint || !dto.dropPoint) {
        throw new BadRequestException('A driver trip needs a pickup point and a drop point');
      }
    } else {
      if (!dto.guideId || dto.driverId) {
        throw new BadRequestException('A guide trip needs exactly one guideId');
      }
      if (!dto.area || !dto.durationMinutes) {
        throw new BadRequestException('A guide trip needs an area and a duration');
      }
    }
    const profile = await this.loadProfileForTrip(dto);
    this.assertCanTakeTrips(profile, now);
    // Price: the app sends none — derive it from the profile's own rate
    // (blueprint §7). 400 only when the profile has no rate either.
    const price = dto.price ?? profile.rate;
    if (price === undefined || price === null) {
      throw new BadRequestException(
        `This ${dto.type} has no rate set — send a price with the trip`,
      );
    }
    const trip = this.trips.create({
      customerId: dto.customerId ?? user.sub,
      driverId: dto.driverId,
      guideId: dto.guideId,
      type: dto.type,
      date: dto.date,
      timeSlot: dto.timeSlot,
      pickupPoint: dto.pickupPoint,
      dropPoint: dto.dropPoint,
      area: dto.area,
      durationMinutes: dto.durationMinutes,
      price,
      guestName: dto.guestName,
      guestPhone: dto.guestPhone,
      status: 'pending',
    });
    return this.trips.save(trip);
  }

  /** The profile behind a trip; drivers must be verified, active, insured. */
  private async loadProfileForTrip(dto: CreateTripDto): Promise<Driver | Guide> {
    if (dto.type === 'driver') {
      const driver = await this.drivers.findOne({ where: { id: dto.driverId } });
      if (!driver) throw new NotFoundException(`Driver ${dto.driverId} not found`);
      return driver;
    }
    const guide = await this.guides.findOne({ where: { id: dto.guideId } });
    if (!guide) throw new NotFoundException(`Guide ${dto.guideId} not found`);
    return guide;
  }

  /**
   * Trip gate: verified + active + (drivers) insurance not lapsed.
   * Insurance is blocked when missing too — a driver who never recorded
   * an expiry has no proven-valid insurance.
   */
  private assertCanTakeTrips(profile: Driver | Guide, now: Date): void {
    if (!profile.idVerified) {
      throw new ForbiddenException('This driver/guide is not verified yet and cannot take trips');
    }
    if (profile.status !== 'active') {
      throw new ForbiddenException('This driver/guide is suspended and cannot take trips');
    }
    if ('insuranceExpiry' in profile) {
      const expiry = (profile as Driver).insuranceExpiry;
      if (!expiry || expiry < todayUtc(now)) {
        throw new ForbiddenException(
          'This driver cannot take new trips: vehicle insurance has lapsed (or was never recorded)',
        );
      }
    }
  }

  // ---- List / get ----

  /** Role-scoped trip list, paginated `{items, meta}`. */
  async listTrips(query: Record<string, unknown>, user: JwtPayload): Promise<TripList> {
    const { page, limit } = parsePagination(query);
    let where: Record<string, unknown> = {};
    if (user.role === 'super_admin') {
      if (query.driverId) where['driverId'] = query.driverId;
      if (query.guideId) where['guideId'] = query.guideId;
      if (query.status) where['status'] = query.status;
      if (query.customerId) where['customerId'] = query.customerId;
    } else if (user.role === 'customer') {
      where = { customerId: user.sub };
    } else if (user.role === 'driver') {
      const mine = await this.drivers.find({ where: { userId: user.sub } });
      where = { driverId: mine.map((d) => d.id) };
      if (mine.length === 0) return { items: [], meta: { total: 0, page, limit } };
    } else if (user.role === 'guide') {
      const mine = await this.guides.find({ where: { userId: user.sub } });
      where = { guideId: mine.map((g) => g.id) };
      if (mine.length === 0) return { items: [], meta: { total: 0, page, limit } };
    } else {
      throw new ForbiddenException(`Role '${user.role}' cannot list trips`);
    }
    const [rows, total] = await this.trips.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    const items = await Promise.all(rows.map((t) => this.enrichTrip(t)));
    return { items, meta: { total, page, limit } };
  }

  async getTrip(id: string, user: JwtPayload): Promise<DriverGuideBooking> {
    const trip = await this.loadTrip(id);
    await this.assertTripAccess(trip, user);
    return this.enrichTrip(trip);
  }

  /**
   * The trip row stores profile ids only — the app reads
   * driverName/guideName, so join the profile name in (defensive:
   * a deleted profile leaves the names unset, never a crash).
   */
  private async enrichTrip(trip: DriverGuideBooking): Promise<DriverGuideBooking> {
    const profile = await this.loadTripProfile(trip);
    if (profile) {
      if (trip.type === 'driver') trip.driverName = profile.name;
      else trip.guideName = profile.name;
    }
    return trip;
  }

  // ---- Status machine ----

  /**
   * Driver/guide (or super admin) moves the trip along the machine.
   * Completing a trip records the Model A commission and counts it.
   */
  async updateStatus(id: string, status: string, user: JwtPayload): Promise<DriverGuideBooking> {
    // Cancellation has its own path (cancel count + immediate customer
    // notice) — never let the status endpoint bypass it.
    if (status === 'cancelled') return this.cancelTrip(id, {}, user);
    const trip = await this.loadTrip(id);
    if (!NEXT_STATUS[trip.status]?.includes(status)) {
      throw new ConflictException(`Cannot move a ${trip.status} trip to ${status}`);
    }
    await this.assertTripActor(trip, user);
    trip.status = status;
    const saved = await this.trips.save(trip);
    if (status === 'assigned') {
      this.notify(trip.customerId, 'trip_assigned', trip);
    }
    if (status === 'completed') {
      await this.completeTrip(trip);
    }
    return saved;
  }

  /** Cancel from any live status. A driver/guide cancel counts and tells the customer at once. */
  async cancelTrip(id: string, dto: CancelTripDto, user: JwtPayload): Promise<DriverGuideBooking> {
    const trip = await this.loadTrip(id);
    if (trip.status === 'completed' || trip.status === 'cancelled') {
      throw new ConflictException(`A ${trip.status} trip cannot be cancelled`);
    }
    const isCustomer = user.role === 'customer' && trip.customerId === user.sub;
    const isSuperAdmin = user.role === 'super_admin';
    let isActor = false;
    if (!isCustomer && !isSuperAdmin) {
      try {
        await this.assertTripActor(trip, user);
        isActor = true;
      } catch {
        isActor = false;
      }
    }
    if (!isCustomer && !isSuperAdmin && !isActor) {
      throw new ForbiddenException(
        'Only the customer, the driver/guide, or super admin can cancel this trip',
      );
    }
    trip.status = 'cancelled';
    trip.cancelledBy = user.role;
    trip.cancelReason = dto.reason;
    const saved = await this.trips.save(trip);
    if (user.role === 'driver' || user.role === 'guide') {
      await this.recordCancel(trip);
      this.notify(trip.customerId, 'trip_cancelled', trip);
    } else {
      const profile = await this.loadTripProfile(trip);
      if (profile) {
        this.notify(profile.userId, 'trip_cancelled_by_customer', trip, {
          by: user.role === 'super_admin' ? 'the super admin' : 'the customer',
        });
      }
    }
    return saved;
  }

  /** Completion side effects: commission row + trips-completed count. */
  private async completeTrip(trip: DriverGuideBooking): Promise<void> {
    const profile = await this.loadTripProfile(trip);
    if (!profile || trip.price === undefined || trip.price === null) return;
    const commission = await this.commissions.createForTrip({
      tripId: trip.id,
      driverId: trip.type === 'driver' ? profile.userId : undefined,
      guideId: trip.type === 'guide' ? profile.userId : undefined,
      fee: trip.price,
    });
    trip.commissionAmount = commission.commissionDue;
    await this.trips.save(trip);
    profile.tripsCompleted += 1;
    if (trip.type === 'driver') await this.drivers.save(profile as Driver);
    else await this.guides.save(profile as Guide);
    this.notify(trip.customerId, 'trip_completed', trip);
  }

  /** A driver/guide cancel increments their cancel count (suspension stays a super-admin action). */
  private async recordCancel(trip: DriverGuideBooking): Promise<void> {
    const profile = await this.loadTripProfile(trip);
    if (!profile) return;
    profile.cancelsCount += 1;
    if (trip.type === 'driver') await this.drivers.save(profile as Driver);
    else await this.guides.save(profile as Guide);
  }

  // ---- Live location (consent-gated) ----

  /** The assigned driver/guide shares a point during a live trip. */
  async shareLocation(
    id: string,
    dto: ShareLocationDto,
    user: JwtPayload,
  ): Promise<LatestLocation> {
    if (!dto.consent) {
      throw new ForbiddenException('Location sharing needs the driver/guide consent for this trip');
    }
    const trip = await this.loadTrip(id);
    if (!LIVE_STATUSES.includes(trip.status)) {
      throw new ConflictException(
        `Location can only be shared while a trip is live (now ${trip.status})`,
      );
    }
    await this.assertTripActor(trip, user);
    const point = this.locations.create({
      tripId: trip.id,
      lat: dto.lat.toFixed(7),
      lng: dto.lng.toFixed(7),
    });
    const saved = await this.locations.save(point);
    return { lat: saved.lat, lng: saved.lng, recordedAt: saved.recordedAt };
  }

  /** The customer (or the driver/guide, or super admin) reads the latest shared point. */
  async latestLocation(id: string, user: JwtPayload): Promise<LatestLocation> {
    const trip = await this.loadTrip(id);
    await this.assertTripAccess(trip, user);
    const points = await this.locations.find({
      where: { tripId: trip.id },
      order: { recordedAt: 'DESC' },
      take: 1,
    });
    const latest = points[0];
    if (!latest) throw new NotFoundException('No location has been shared for this trip yet');
    return { lat: latest.lat, lng: latest.lng, recordedAt: latest.recordedAt };
  }

  // ---- SOS ----

  /** Record an SOS for a trip and emit it on the notification bus. */
  async raiseSos(id: string, dto: RaiseSosDto, user: JwtPayload): Promise<TripSosEvent> {
    const trip = await this.loadTrip(id);
    await this.assertTripAccess(trip, user);
    if (trip.status === 'completed' || trip.status === 'cancelled') {
      throw new ConflictException(`Cannot raise SOS on a ${trip.status} trip`);
    }
    const event = this.sosEvents.create({
      tripId: trip.id,
      raisedBy: user.sub,
      lat: dto.lat !== undefined ? dto.lat.toFixed(7) : undefined,
      lng: dto.lng !== undefined ? dto.lng.toFixed(7) : undefined,
      status: 'raised',
    });
    const saved = await this.sosEvents.save(event);
    // Alert the other party on the trip (customer ↔ driver/guide) via the
    // existing bus — SPG ops pick the SOS up from the recorded event.
    const otherParty =
      user.sub === trip.customerId ? (await this.loadTripProfile(trip))?.userId : trip.customerId;
    if (otherParty) {
      this.notify(otherParty, 'trip_sos', trip);
    }
    return saved;
  }

  /** Super admin marks an SOS resolved. */
  async resolveSos(tripId: string, sosId: string): Promise<TripSosEvent> {
    const event = await this.sosEvents.findOne({ where: { id: sosId, tripId } });
    if (!event) throw new NotFoundException(`SOS ${sosId} not found on trip ${tripId}`);
    if (event.status === 'resolved') {
      throw new ConflictException('This SOS is already resolved');
    }
    event.status = 'resolved';
    event.resolvedAt = new Date();
    return this.sosEvents.save(event);
  }

  /** All SOS events on a trip (customer / driver/guide / super admin). */
  async listSos(id: string, user: JwtPayload): Promise<TripSosEvent[]> {
    const trip = await this.loadTrip(id);
    await this.assertTripAccess(trip, user);
    return this.sosEvents.find({ where: { tripId: trip.id }, order: { createdAt: 'DESC' } });
  }

  // ---- Rating (reuses the reviews flow) ----

  /**
   * The customer rates the driver/guide after a completed trip. Writes
   * a review row (review.driver_id / guide_id, linked to the trip) and
   * refreshes the profile's average rating from all their reviews.
   *
   * One review per trip: a second rating of the same trip is a 409
   * (the review row carries trip_id, so the check is exact).
   */
  async rateTrip(id: string, dto: RateTripDto, user: JwtPayload): Promise<Review> {
    const trip = await this.loadTrip(id);
    if (trip.customerId !== user.sub) {
      throw new ForbiddenException('Only the customer on this trip can rate it');
    }
    if (trip.status !== 'completed') {
      throw new ForbiddenException('You can rate a trip only after it is completed');
    }
    const existing = await this.reviews.findOne({
      where: { tripId: trip.id, customerId: user.sub },
    });
    if (existing) {
      throw new ConflictException('You have already rated this trip');
    }
    const review = this.reviews.create({
      customerId: user.sub,
      driverId: trip.driverId,
      guideId: trip.guideId,
      tripId: trip.id,
      rating: dto.rating,
      text: dto.text,
      photos: [],
    });
    const saved = await this.reviews.save(review);
    await this.refreshProfileRating(trip);
    return saved;
  }

  private async refreshProfileRating(trip: DriverGuideBooking): Promise<void> {
    const profile = await this.loadTripProfile(trip);
    if (!profile) return;
    const average =
      trip.type === 'driver'
        ? await this.reviews.average('rating', { driverId: trip.driverId })
        : await this.reviews.average('rating', { guideId: trip.guideId });
    if (average === null || average === undefined) return;
    profile.rating = (Math.round(average * 100) / 100).toFixed(2);
    if (trip.type === 'driver') await this.drivers.save(profile as Driver);
    else await this.guides.save(profile as Guide);
  }

  // ---- Book for guest (delegates to the bookings modules, no edits there) ----

  /**
   * A driver/guide books a restaurant table for their guest. The
   * bookings service sets channel with_driver/with_guide and the
   * booked-by driver/guide id from the caller's token.
   */
  async bookRestaurantForGuest(
    dto: CreateBookingDto,
    user: JwtPayload,
  ): Promise<ReturnType<BookingsService['create']>> {
    return this.bookings.create(dto, user);
  }

  /**
   * A driver/guide books a hotel room for their guest. The booking is
   * recorded under the driver/guide's own account, with the channel
   * (with_driver/with_guide) and the booked-by driver/guide id stored
   * on the hotel booking — same as restaurant book-for-guest.
   */
  async bookHotelForGuest(
    dto: CreateHotelBookingDto,
    user: JwtPayload,
  ): Promise<ReturnType<HotelBookingsService['create']>> {
    const profileId = await this.findOwnProfileId(user);
    return this.hotelBookings.create(dto, user, {
      channel: user.role === 'guide' ? 'with_guide' : 'with_driver',
      driverId: user.role === 'driver' ? profileId : undefined,
      guideId: user.role === 'guide' ? profileId : undefined,
    });
  }

  /** The caller driver's/guide's profile id (null when they have no profile). */
  private async findOwnProfileId(user: JwtPayload): Promise<string | undefined> {
    if (user.role === 'driver') {
      const mine = await this.drivers.findOne({ where: { userId: user.sub } });
      return mine?.id;
    }
    if (user.role === 'guide') {
      const mine = await this.guides.findOne({ where: { userId: user.sub } });
      return mine?.id;
    }
    return undefined;
  }

  // ---- Helpers ----

  private async loadTrip(id: string): Promise<DriverGuideBooking> {
    const trip = await this.trips.findOne({ where: { id } });
    if (!trip) throw new NotFoundException(`Trip ${id} not found`);
    return trip;
  }

  private async loadTripProfile(trip: DriverGuideBooking): Promise<Driver | Guide | null> {
    if (trip.type === 'driver' && trip.driverId) {
      return this.drivers.findOne({ where: { id: trip.driverId } });
    }
    if (trip.type === 'guide' && trip.guideId) {
      return this.guides.findOne({ where: { id: trip.guideId } });
    }
    return null;
  }

  /** Customer on the trip, its driver/guide, or super admin. */
  private async assertTripAccess(trip: DriverGuideBooking, user: JwtPayload): Promise<void> {
    if (user.role === 'super_admin' || trip.customerId === user.sub) return;
    try {
      await this.assertTripActor(trip, user);
    } catch {
      throw new ForbiddenException('You are not on this trip');
    }
  }

  /** The driver/guide assigned to the trip (by profile owner) or super admin. */
  private async assertTripActor(trip: DriverGuideBooking, user: JwtPayload): Promise<void> {
    if (user.role === 'super_admin') return;
    const profile = await this.loadTripProfile(trip);
    if (!profile || profile.userId !== user.sub) {
      throw new ForbiddenException('Only the assigned driver/guide can do this');
    }
    if (
      (user.role === 'driver' && trip.type !== 'driver') ||
      (user.role === 'guide' && trip.type !== 'guide')
    ) {
      throw new ForbiddenException('Only the assigned driver/guide can do this');
    }
  }

  /**
   * Push + WhatsApp via the existing notification bus (never a new
   * channel). The message is rendered from the trip_* template of the
   * same name (notifications.templates.ts) — the text lives in one
   * place, and super admin can edit it from the admin panel.
   */
  private notify(
    userId: string,
    type: string,
    trip: DriverGuideBooking,
    extraVars: Record<string, string> = {},
  ): void {
    for (const channel of ['push', 'whatsapp'] as const) {
      this.events.emitEvent({
        type,
        userId,
        channel,
        template: type,
        vars: { date: trip.date, type: trip.type, id: trip.id, ...extraVars },
        relatedTripId: trip.id,
      });
    }
  }
}
