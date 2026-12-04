/**
 * Pure seed-mapping functions for the Phase 5 hotel seed import.
 *
 * Every rule is documented here. Seed string ids (seed-hotel-cp, ...) are
 * NEVER stored: the runner keeps a seed-id → uuid map in memory and
 * passes resolved uuids in. All hotel names, addresses and room rates are
 * PLACEHOLDER — the blueprint gives no hotel data (§2 covers restaurants
 * only), so the seed invents 3 Delhi hotels to make the hotel flow
 * testable. Replace them with real onboarding data before launch.
 */

export interface SeedHotel {
  hotel_id: string;
  name: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  star_rating: number;
  check_in_time: string;
  check_out_time: string;
  amenities: Record<string, unknown>;
  policies: Record<string, unknown>;
  photos: Record<string, unknown>[];
  status: string;
}

export interface SeedRoom {
  room_id: string;
  hotel_id: string;
  room_type: string;
  size_sqft: number;
  bed_type: string;
  max_guests: number;
  /** PLACEHOLDER rate — see the file header. */
  price_per_night: number;
  photos: Record<string, unknown>[];
}

/** Values the runner saves as a hotels row (id is DB-generated). */
export interface HotelValues {
  name: string;
  address: string;
  latitude?: string;
  longitude?: string;
  starRating?: number;
  checkInTime?: string;
  checkOutTime?: string;
  amenities: Record<string, unknown>;
  policies?: Record<string, unknown>;
  photos: Record<string, unknown>[];
  status: string;
}

export interface RoomValues {
  hotelId: string;
  roomType: string;
  sizeSqft?: number;
  bedType?: string;
  maxGuests: number;
  pricePerNight: number;
  photos: Record<string, unknown>[];
}

/** Values the runner saves as room_availability rows (id is DB-generated). */
export interface RoomAvailabilityValues {
  roomId: string;
  date: string;
  roomsFree: number;
  priceForDate?: number;
}

/** Seed convention: how many rooms of each type are free per seeded date. */
export const SEED_ROOMS_FREE = 5;
/** Seed convention: availability is seeded for this many days from the run date. */
export const SEED_AVAILABILITY_DAYS = 60;

export function mapHotel(row: SeedHotel): HotelValues {
  return {
    name: row.name,
    address: row.address,
    latitude: row.latitude === null ? undefined : String(row.latitude),
    longitude: row.longitude === null ? undefined : String(row.longitude),
    starRating: row.star_rating,
    checkInTime: row.check_in_time,
    checkOutTime: row.check_out_time,
    amenities: row.amenities,
    policies: row.policies,
    photos: row.photos,
    status: row.status,
  };
}

export function mapRoom(row: SeedRoom, hotelUuid: string): RoomValues {
  return {
    hotelId: hotelUuid,
    roomType: row.room_type,
    sizeSqft: row.size_sqft,
    bedType: row.bed_type,
    maxGuests: row.max_guests,
    pricePerNight: row.price_per_night,
    photos: row.photos,
  };
}

function dateOnly(d: Date): string {
  // UTC getters: availability dates are calendar dates, so they must not
  // shift with the server's timezone (a UTC-midnight input became the
  // previous day in America/Toronto with local getters).
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/**
 * Availability rows for one room: SEED_ROOMS_FREE rooms free on every
 * date from `from` for SEED_AVAILABILITY_DAYS days, at the base price
 * (priceForDate left unset — the room's price_per_night applies).
 */
export function availabilityRowsFor(
  roomUuid: string,
  from: Date = new Date(),
  days: number = SEED_AVAILABILITY_DAYS,
): RoomAvailabilityValues[] {
  const rows: RoomAvailabilityValues[] = [];
  for (let i = 0; i < days; i++) {
    rows.push({
      roomId: roomUuid,
      date: dateOnly(new Date(from.getTime() + i * 86_400_000)),
      roomsFree: SEED_ROOMS_FREE,
    });
  }
  return rows;
}
