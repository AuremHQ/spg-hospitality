import { readFileSync } from 'fs';
import { join } from 'path';
import {
  addDays,
  joinCuisine,
  mapOffer,
  mapOperatingHoursRow,
  mapRestaurant,
  mapSeedMenu,
  mapTable,
  mapTableArea,
} from './seed-discovery-mapping';
import type {
  SeedMenu,
  SeedOffer,
  SeedOperatingHoursRow,
  SeedRestaurant,
  SeedTable,
} from './seed-discovery-mapping';

function loadSeed<T>(file: string): T {
  return JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'seed', file), 'utf8')) as T;
}

const restaurants = loadSeed<SeedRestaurant[]>('restaurants.json');
const hours = loadSeed<{ rows: SeedOperatingHoursRow[] }>('operating-hours.json');
const menus = loadSeed<{ menus: SeedMenu[] }>('menus.json');
const tables = loadSeed<{ tables: SeedTable[] }>('tables.json');
const offers = loadSeed<{ offers: SeedOffer[] }>('offers.json');

describe('seed JSONs (real files)', () => {
  it('contain the expected counts', () => {
    expect(restaurants).toHaveLength(3);
    expect(hours.rows).toHaveLength(21);
    expect(menus.menus).toHaveLength(7);
    expect(tables.tables).toHaveLength(30);
    expect(offers.offers).toHaveLength(4);
  });
});

describe('joinCuisine', () => {
  it('joins the cuisine array with ", "', () => {
    expect(joinCuisine(['North Indian', 'Mughlai', 'Kebab', 'Seafood'])).toBe(
      'North Indian, Mughlai, Kebab, Seafood',
    );
  });
});

describe('mapRestaurant', () => {
  it('maps Moets: joined cuisine, min price, string rating, veg folded in', () => {
    const moets = restaurants.find((r) => r.restaurant_id === 'seed-moets-cp') as SeedRestaurant;
    const { values } = mapRestaurant(moets);
    expect(values.name).toBe('Moets Since 1965');
    expect(values.cuisine).toBe('North Indian, Mughlai, Kebab, Seafood');
    expect(values.priceForTwo).toBe(2000); // min kept, max 2500 dropped
    expect(values.rating).toBe('4.3');
    expect(values.phone).toBe('+91 78610 04444');
    expect(values.amenities['veg']).toBe(true);
    expect(values.amenities['alcohol']).toBe(true);
    expect(values.status).toBe('approved');
    expect(values.latitude).toBeUndefined();
    expect(values.longitude).toBeUndefined();
  });

  it('keeps serves_veg null (unknown) for Dramz/Brewtally — never false', () => {
    for (const row of restaurants) {
      const { values } = mapRestaurant(row);
      if (row.restaurant_id === 'seed-moets-cp') {
        expect(values.amenities['veg']).toBe(true);
      } else {
        expect(values.amenities['veg']).toBeNull();
      }
    }
  });

  it('never writes a seed id anywhere in the mapped values', () => {
    for (const row of restaurants) {
      const { values } = mapRestaurant(row);
      expect(JSON.stringify(values)).not.toContain('seed-');
    }
  });
});

describe('mapOperatingHoursRow', () => {
  it('remaps the seed restaurant id to the given uuid', () => {
    const row = hours.rows[0];
    const mapped = mapOperatingHoursRow(row, 'uuid-moets');
    expect(mapped.restaurantId).toBe('uuid-moets');
    expect(mapped.dayOfWeek).toBe(0);
    expect(mapped.openTime).toBe('11:00');
    expect(mapped.closeTime).toBe('23:00');
    expect(mapped.isClosed).toBe(false);
    expect(JSON.stringify(mapped)).not.toContain('seed-');
  });

  it('keeps cross-midnight rows as-is (Dramz 13:00–01:00)', () => {
    const dramz = hours.rows.find(
      (r) => r.restaurant_id === 'seed-dramz-delhi',
    ) as SeedOperatingHoursRow;
    const mapped = mapOperatingHoursRow(dramz, 'uuid-dramz');
    expect(mapped.openTime).toBe('13:00');
    expect(mapped.closeTime).toBe('01:00');
  });
});

describe('mapSeedMenu', () => {
  it('produces 28 menu rows + 18 set-menu dishes from the 7 seed menus', () => {
    let menuRows = 0;
    let dishRows = 0;
    for (const menu of menus.menus) {
      const mapped = mapSeedMenu(menu, 'uuid-r');
      menuRows += mapped.menus.length;
      dishRows += mapped.dishes.length;
    }
    expect(menuRows).toBe(28); // 3 fixed + 25 a-la-carte items
    expect(dishRows).toBe(18); // 3 fixed menus x 6 dishes
  });

  it('sets every menu row to approved with a null price (PLACEHOLDER)', () => {
    for (const menu of menus.menus) {
      const mapped = mapSeedMenu(menu, 'uuid-r');
      for (const row of mapped.menus) {
        expect(row.status).toBe('approved');
        expect(row.price).toBeUndefined();
      }
    }
  });

  it('fixed-price: one menu row + dishes keyed by the seed menu id, veg dropped', () => {
    const fixed = menus.menus.find((m) => m.menu_type === 'fixed-price') as SeedMenu;
    const mapped = mapSeedMenu(fixed, 'uuid-moets');
    expect(mapped.menus).toHaveLength(1);
    expect(mapped.menus[0].type).toBe('fixed_price');
    expect(mapped.menus[0].category).toBe('food');
    expect(mapped.menus[0].timings).toBe('all day');
    expect(mapped.dishes).toHaveLength(6);
    expect(mapped.dishes[0].menuSeedId).toBe('seed-moets-set');
    expect(mapped.dishes[0].dishOrder).toBe(1);
    expect('veg' in mapped.dishes[0]).toBe(false);
  });

  it('a-la-carte: one row per item, menu-level name dropped, veg kept per item', () => {
    const alacarte = menus.menus.find((m) => m.menu_id === 'seed-brewtally-bar') as SeedMenu;
    const mapped = mapSeedMenu(alacarte, 'uuid-brewtally');
    expect(mapped.menus).toHaveLength(1);
    expect(mapped.menus[0].type).toBe('a_la_carte');
    expect(mapped.menus[0].category).toBe('beverages');
    expect(mapped.menus[0].name).toBe('PLACEHOLDER — Wheat Beer (in-house brew)');
    expect(mapped.menus[0].veg).toBe(true);
  });
});

describe('mapTableArea / mapTable', () => {
  it('maps booth → indoor (Brewtally t09/t10)', () => {
    const booth = tables.tables.filter((t) => t.area === 'booth');
    expect(booth).toHaveLength(2);
    for (const row of booth) {
      expect(mapTableArea(row.area).values).toBe('indoor');
      expect(mapTable(row, 'uuid-brewtally').values.area).toBe('indoor');
    }
  });

  it('leaves indoor/rooftop/bar untouched and rejects unknown areas', () => {
    expect(mapTableArea('rooftop').values).toBe('rooftop');
    expect(() => mapTableArea('garden')).toThrow('Unknown table area');
  });

  it('maps allocation walkin → true, booking → false (7 booking / 3 walk-in per restaurant)', () => {
    const moetsTables = tables.tables.filter((t) => t.restaurant_id === 'seed-moets-cp');
    const mapped = moetsTables.map((t) => mapTable(t, 'uuid-moets').values);
    expect(mapped.filter((m) => m.walkinHold).length).toBe(3);
    expect(mapped.filter((m) => !m.walkinHold).length).toBe(7);
    expect(mapped.every((m) => m.status === 'free')).toBe(true);
  });

  it('never writes a seed id into table values', () => {
    for (const row of tables.tables) {
      const { values } = mapTable(row, 'uuid-x');
      expect(JSON.stringify(values)).not.toContain('seed-');
    }
  });
});

describe('addDays / mapOffer', () => {
  it('adds 365 days to 2026-12-04 → 2027-12-04', () => {
    expect(addDays('2026-12-04', 365).toISOString().slice(0, 10)).toBe('2027-12-04');
  });

  it('defaults valid_to to valid_from + 365d and formats value as a decimal string', () => {
    for (const row of offers.offers) {
      const { values, notes } = mapOffer(row, 'uuid-r');
      expect(values.validFrom.toISOString().slice(0, 10)).toBe('2026-12-04');
      expect(values.validTo.toISOString().slice(0, 10)).toBe('2027-12-04');
      expect(notes.join(' ')).toContain('valid_to null');
      expect(values.value).toMatch(/^\d+\.00$/);
      expect(values.status).toBe('active');
      expect(JSON.stringify(values)).not.toContain('seed-');
    }
    const brewtally25 = offers.offers.find(
      (o) => o.offer_id === 'seed-brewtally-flat25',
    ) as SeedOffer;
    expect(mapOffer(brewtally25, 'uuid-r').values.value).toBe('25.00');
  });
});
