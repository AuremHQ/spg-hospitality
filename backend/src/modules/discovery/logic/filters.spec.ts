import { applyFilters } from './filters';
import type { RestaurantSummary } from './types';

function summary(
  overrides: Partial<RestaurantSummary> & { restaurant_id: string },
): RestaurantSummary {
  return {
    name: overrides.restaurant_id,
    latitude: null,
    longitude: null,
    serves_alcohol: false,
    serves_veg: null,
    has_active_offer: false,
    operating_hours: [],
    ...overrides,
  };
}

const moets = summary({
  restaurant_id: 'seed-moets-cp',
  serves_alcohol: true,
  serves_veg: true,
  has_active_offer: true,
  operating_hours: [{ day_of_week: 5, open_time: '11:00', close_time: '23:00', is_closed: false }],
});
const dramz = summary({
  restaurant_id: 'seed-dramz-delhi',
  serves_alcohol: true,
  serves_veg: null,
  has_active_offer: true,
  operating_hours: [{ day_of_week: 5, open_time: '13:00', close_time: '01:00', is_closed: false }],
});
const dry = summary({ restaurant_id: 'seed-dry', serves_alcohol: false, serves_veg: true });

describe('applyFilters', () => {
  it('vegOnly keeps only verified-veg restaurants (null = unknown, excluded)', () => {
    expect(applyFilters([moets, dramz, dry], { vegOnly: true })).toEqual([moets, dry]);
  });
  it('alcoholOnly keeps only restaurants serving alcohol', () => {
    expect(applyFilters([moets, dramz, dry], { alcoholOnly: true })).toEqual([moets, dramz]);
  });
  it('hasOffer keeps only restaurants with an active offer', () => {
    expect(applyFilters([moets, dramz, dry], { hasOffer: true })).toEqual([moets, dramz]);
  });
  it('openNow at Friday 20:30 IST keeps both Moets and Dramz', () => {
    const kept = applyFilters([moets, dramz], {
      openNow: true,
      dayOfWeek: 5,
      timeMinutes: 20 * 60 + 30,
    });
    expect(kept).toEqual([moets, dramz]);
  });
  it('openNow at Saturday 01:00 IST keeps only Dramz (cross-midnight)', () => {
    const kept = applyFilters([moets, dramz], {
      openNow: true,
      dayOfWeek: 6,
      timeMinutes: 60,
    });
    expect(kept).toEqual([dramz]);
  });
  it('openNow without dayOfWeek/timeMinutes throws instead of guessing', () => {
    expect(() => applyFilters([moets], { openNow: true })).toThrow(
      'openNow filter needs dayOfWeek and timeMinutes',
    );
  });
  it('combines filters with AND', () => {
    expect(applyFilters([moets, dramz, dry], { vegOnly: true, alcoholOnly: true })).toEqual([
      moets,
    ]);
  });
});
