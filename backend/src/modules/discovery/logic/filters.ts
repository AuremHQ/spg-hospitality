/**
 * Listing filters — blueprint §4 search and filters
 * (by name, cuisine, area, price, rating, open now, alcohol served,
 * parking, offers). This module covers the boolean filters; name/cuisine/
 * area/price/rating filtering is a plain match on the listing and lives in
 * the Phase 1 backend. All filters combine with AND and preserve the
 * caller's order (call sortByDistance first, then filter).
 */
import { isOpenNow } from './open-now';
import type { RestaurantSummary } from './types';

export interface FilterCriteria {
  vegOnly?: boolean;
  alcoholOnly?: boolean;
  hasOffer?: boolean;
  /** openNow requires dayOfWeek + timeMinutes — never guess the time. */
  openNow?: boolean;
  dayOfWeek?: number;
  timeMinutes?: number;
}

export function applyFilters(
  restaurants: RestaurantSummary[],
  criteria: FilterCriteria,
): RestaurantSummary[] {
  if (
    criteria.openNow &&
    (criteria.dayOfWeek === undefined || criteria.timeMinutes === undefined)
  ) {
    throw new Error('openNow filter needs dayOfWeek and timeMinutes');
  }
  return restaurants.filter((r) => {
    // serves_veg null means "unknown / not verified" — never include it in a
    // veg-only list. Only Moets has verified veg in blueprint §2.
    if (criteria.vegOnly && r.serves_veg !== true) return false;
    if (criteria.alcoholOnly && !r.serves_alcohol) return false;
    if (criteria.hasOffer && !r.has_active_offer) return false;
    if (
      criteria.openNow &&
      !isOpenNow(r.operating_hours, criteria.dayOfWeek as number, criteria.timeMinutes as number)
    ) {
      return false;
    }
    return true;
  });
}
