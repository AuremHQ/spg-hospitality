/**
 * Pure seed-mapping functions for the Phase 1 discovery seed import.
 *
 * Every rule comes from schema-mapping.md (phase-1). These functions touch
 * no database — the runner (seed-discovery.ts) calls them and saves the
 * results. Seed string ids (seed-moets-cp, ...) are NEVER stored: the
 * runner keeps a seed-id → uuid map in memory and passes resolved uuids
 * in. All dish names and all prices are PLACEHOLDER — price is always
 * null/undefined, never invented.
 */

export interface SeedRestaurant {
  restaurant_id: string;
  name: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  cuisine: string[];
  price_for_two_min: number;
  price_for_two_max: number;
  rating: number;
  phone_real: string;
  pooled_number: string | null;
  qr_image_url: string | null;
  photos: Record<string, unknown>[];
  amenities: Record<string, unknown>;
  serves_veg: boolean | null;
  status: string;
  fssai_licence_no: string | null;
  fssai_expiry: string | null;
  liquor_licence_no: string | null;
  liquor_expiry: string | null;
}

export interface SeedOperatingHoursRow {
  restaurant_id: string;
  day_of_week: number;
  open_time: string;
  close_time: string;
  is_closed: boolean;
}

export interface SeedMenuDish {
  dish_name: string;
  order: number;
  veg: boolean;
}

export interface SeedMenuItem {
  item_name: string;
  price: number | null;
  veg: boolean;
  available: boolean;
}

export interface SeedMenu {
  menu_id: string;
  restaurant_id: string;
  menu_type: 'fixed-price' | 'a-la-carte';
  name: string;
  price_per_person: number | null;
  timings?: string;
  category?: string;
  dishes?: SeedMenuDish[];
  items?: SeedMenuItem[];
}

export interface SeedTable {
  table_id: string;
  restaurant_id: string;
  area: string;
  seats: number;
  status: string;
  allocation: string;
}

export interface SeedOffer {
  offer_id: string;
  restaurant_id: string;
  type: string;
  value: number;
  valid_from: string;
  valid_to: string | null;
  terms: string;
  status: string;
}

/** Values the runner saves as a restaurants row (id is DB-generated). */
export interface RestaurantValues {
  name: string;
  address: string;
  latitude?: string;
  longitude?: string;
  cuisine?: string;
  priceForTwo?: number;
  rating?: string;
  phone?: string;
  pooledNumber?: string;
  qrImageUrl?: string;
  photos: Record<string, unknown>[];
  amenities: Record<string, unknown>;
  status: string;
  adminUserId?: string;
  fssaiLicenceNo?: string;
  fssaiExpiry?: string;
  liquorLicenceNo?: string;
  liquorExpiry?: string;
}

export interface OperatingHoursValues {
  restaurantId: string;
  dayOfWeek: number;
  openTime?: string;
  closeTime?: string;
  isClosed: boolean;
}

export interface MenuValues {
  restaurantId: string;
  type: 'fixed_price' | 'a_la_carte';
  category: string;
  name: string;
  description?: string;
  price?: number;
  veg?: boolean;
  available: boolean;
  timings?: string;
  photoUrl?: string;
  status: string;
}

/** Dish values — the runner fills setMenuId from the saved menu's uuid. */
export interface SetMenuDishValues {
  menuSeedId: string;
  setMenuId?: string;
  dishName: string;
  description?: string;
  dishOrder: number;
}

export interface TableValues {
  restaurantId: string;
  area: string;
  seats: number;
  status: string;
  walkinHold: boolean;
}

export interface OfferValues {
  restaurantId: string;
  type: string;
  value: string;
  validFrom: Date;
  validTo: Date;
  terms?: string;
  status: string;
}

export interface Mapped<T> {
  values: T;
  /** Every mapping decision, so the runner can log it. */
  notes: string[];
}

/** Cuisine array → the single varchar column (schema-mapping.md rule). */
export function joinCuisine(cuisine: string[]): string {
  return cuisine.join(', ');
}

/**
 * serves_veg has no column — fold it into amenities as `veg`.
 * null means "unknown / not verified", NOT false.
 */
export function foldAmenities(
  amenities: Record<string, unknown>,
  servesVeg: boolean | null,
): Record<string, unknown> {
  return { ...amenities, veg: servesVeg };
}

export function mapRestaurant(row: SeedRestaurant): Mapped<RestaurantValues> {
  const notes: string[] = [
    `cuisine joined with ", " → "${joinCuisine(row.cuisine)}"`,
    `price_for_two: min ${row.price_for_two_min} kept, max ${row.price_for_two_max} dropped (no single column holds the range)`,
    `serves_veg (${String(row.serves_veg)}) folded into amenities.veg; serves_alcohol read from amenities.alcohol`,
    'dropped seed-only fields: rating_alt, rating_source, phone_alt, area, branch, *_note, verification',
  ];
  return {
    values: {
      name: row.name,
      address: row.address,
      latitude: row.latitude === null ? undefined : String(row.latitude),
      longitude: row.longitude === null ? undefined : String(row.longitude),
      cuisine: joinCuisine(row.cuisine),
      priceForTwo: row.price_for_two_min,
      rating: String(row.rating),
      phone: row.phone_real,
      pooledNumber: row.pooled_number ?? undefined,
      qrImageUrl: row.qr_image_url ?? undefined,
      photos: row.photos,
      amenities: foldAmenities(row.amenities, row.serves_veg),
      status: row.status,
      adminUserId: undefined,
      fssaiLicenceNo: row.fssai_licence_no ?? undefined,
      fssaiExpiry: row.fssai_expiry ?? undefined,
      liquorLicenceNo: row.liquor_licence_no ?? undefined,
      liquorExpiry: row.liquor_expiry ?? undefined,
    },
    notes,
  };
}

export function mapOperatingHoursRow(
  row: SeedOperatingHoursRow,
  restaurantUuid: string,
): OperatingHoursValues {
  return {
    restaurantId: restaurantUuid,
    dayOfWeek: row.day_of_week,
    openTime: row.open_time,
    closeTime: row.close_time,
    isClosed: row.is_closed,
  };
}

export interface MappedMenu {
  menus: MenuValues[];
  dishes: SetMenuDishValues[];
  notes: string[];
}

/**
 * One seed menu → one or more menus rows. Fixed-price: ONE row + its
 * set-menu dishes (dish veg flag is dropped — set_menu_dishes has no veg
 * column). A-la-carte: ONE row per item; the menu-level name is dropped
 * (no column for it). Every row gets status 'approved' (seed menus were
 * reviewed as intentional placeholders). Every price stays null.
 */
export function mapSeedMenu(menu: SeedMenu, restaurantUuid: string): MappedMenu {
  const notes: string[] = [];
  if (menu.menu_type === 'fixed-price') {
    const dishes: SetMenuDishValues[] = (menu.dishes ?? []).map((d) => ({
      menuSeedId: menu.menu_id,
      dishName: d.dish_name,
      dishOrder: d.order,
    }));
    notes.push(
      `fixed-price "${menu.name}": 1 menu row (price_per_person null → price null, PLACEHOLDER) + ${dishes.length} set-menu dishes; dish veg flags dropped (no veg column)`,
    );
    return {
      menus: [
        {
          restaurantId: restaurantUuid,
          type: 'fixed_price',
          category: 'food',
          name: menu.name,
          price: undefined,
          available: true,
          timings: menu.timings,
          status: 'approved',
        },
      ],
      dishes,
      notes,
    };
  }
  const menus: MenuValues[] = (menu.items ?? []).map((item) => ({
    restaurantId: restaurantUuid,
    type: 'a_la_carte',
    category: menu.category ?? 'food',
    name: item.item_name,
    price: undefined,
    veg: item.veg,
    available: item.available,
    status: 'approved',
  }));
  notes.push(
    `a-la-carte "${menu.name}": menu-level name dropped (no column), ${menus.length} item rows; every price null (PLACEHOLDER)`,
  );
  return { menus, dishes: [], notes };
}

/** Seed "booth" is not in the entity enum — map it to indoor and log it. */
export function mapTableArea(area: string): Mapped<string> {
  if (area === 'booth') {
    return {
      values: 'indoor',
      notes: [`area "booth" → "indoor" (booth is not in the entity enum)`],
    };
  }
  if (area !== 'indoor' && area !== 'rooftop' && area !== 'bar') {
    throw new Error(`Unknown table area "${area}" — expected indoor | rooftop | bar | booth`);
  }
  return { values: area, notes: [] };
}

/**
 * Seed `allocation` has no column — map to walkinHold: walkin → true,
 * booking → false. The 7 booking / 3 walk-in split is a seed convention,
 * not blueprint data.
 */
export function mapTable(row: SeedTable, restaurantUuid: string): Mapped<TableValues> {
  const area = mapTableArea(row.area);
  if (row.allocation !== 'walkin' && row.allocation !== 'booking') {
    throw new Error(`Unknown table allocation "${row.allocation}" — expected walkin | booking`);
  }
  return {
    values: {
      restaurantId: restaurantUuid,
      area: area.values,
      seats: row.seats,
      status: row.status,
      walkinHold: row.allocation === 'walkin',
    },
    notes: [
      ...area.notes,
      `allocation "${row.allocation}" → walkinHold ${String(row.allocation === 'walkin')}`,
    ],
  };
}

/** 'YYYY-MM-DD' + N days, as a UTC-midnight Date. */
export function addDays(dateStr: string, days: number): Date {
  const date = new Date(`${dateStr}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}

export function mapOffer(row: SeedOffer, restaurantUuid: string): Mapped<OfferValues> {
  const notes: string[] = [];
  let validTo: Date;
  if (row.valid_to) {
    validTo = new Date(`${row.valid_to}T00:00:00Z`);
  } else {
    // Entity requires valid_to NOT NULL — seed default, flagged in the log.
    validTo = addDays(row.valid_from, 365);
    notes.push(
      `valid_to null → defaulted to valid_from + 365d (${validTo.toISOString().slice(0, 10)}) — seed default, restaurant sets the real end date`,
    );
  }
  notes.push('verified flag dropped (no column)');
  return {
    values: {
      restaurantId: restaurantUuid,
      type: row.type,
      value: row.value.toFixed(2),
      validFrom: new Date(`${row.valid_from}T00:00:00Z`),
      validTo,
      terms: row.terms,
      status: row.status,
    },
    notes,
  };
}
