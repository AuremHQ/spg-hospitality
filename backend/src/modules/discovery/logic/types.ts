/**
 * Shared types for the Phase 1 discovery logic.
 * Mirrors blueprint §11 field names (OperatingHours, Restaurants) so the
 * Phase 1 backend can reuse these shapes directly.
 */

/** One row of the OperatingHours table (§11). */
export interface OperatingHoursRow {
  restaurant_id?: string;
  /** 0 = Sunday ... 6 = Saturday (same as JS Date.getDay()). */
  day_of_week: number;
  /** "HH:MM", 24-hour clock. */
  open_time: string;
  /** "HH:MM", 24-hour clock. close < open means the range crosses midnight. */
  close_time: string;
  is_closed: boolean;
}

/** Minimal restaurant shape the discovery logic needs. */
export interface RestaurantSummary {
  restaurant_id: string;
  name: string;
  /** null until the real map pin is collected at onboarding (§2 gives no lat/long). */
  latitude: number | null;
  longitude: number | null;
  serves_alcohol: boolean;
  /** null = unknown / not verified in the blueprint (veg is only verified for Moets). */
  serves_veg: boolean | null;
  has_active_offer: boolean;
  operating_hours: OperatingHoursRow[];
}
