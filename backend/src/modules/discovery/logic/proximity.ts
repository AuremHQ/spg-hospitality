/**
 * GPS proximity — blueprint §4 ("Listings are sorted by GPS proximity to
 * the customer, nearest first").
 *
 * Pure haversine math (no PostGIS needed at this scale). Restaurants with
 * no location (latitude/longitude null — the seed data has none until
 * onboarding collects the real map pin) sort last with distance null.
 */

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // mean Earth radius in km
  const toRad = (d: number): number => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export interface WithDistance<T> {
  item: T;
  /** null when the restaurant has no coordinates yet. */
  distance_km: number | null;
}

/**
 * Sort a list nearest-first from (lat, lon). Returns a NEW array (the
 * input is not mutated) and keeps the original order for equal distances.
 */
export function sortByDistance<T extends { latitude: number | null; longitude: number | null }>(
  items: T[],
  lat: number,
  lon: number,
): Array<WithDistance<T>> {
  return items
    .map((item, index) => ({
      item,
      index,
      distance_km:
        item.latitude === null || item.longitude === null
          ? null
          : haversineKm(lat, lon, item.latitude, item.longitude),
    }))
    .sort((a, b) => {
      if (a.distance_km === null && b.distance_km === null) return a.index - b.index;
      if (a.distance_km === null) return 1;
      if (b.distance_km === null) return -1;
      if (a.distance_km !== b.distance_km) return a.distance_km - b.distance_km;
      return a.index - b.index;
    })
    .map(({ item, distance_km }) => ({ item, distance_km }));
}
