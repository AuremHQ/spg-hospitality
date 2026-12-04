import { NotFoundException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import { Menu } from '../../database/entities/menu.entity';
import { Offer } from '../../database/entities/offer.entity';
import { OperatingHours } from '../../database/entities/operating-hours.entity';
import { Restaurant } from '../../database/entities/restaurant.entity';
import { SetMenuDish } from '../../database/entities/set-menu-dish.entity';
import { RestaurantTable } from '../../database/entities/table.entity';
import { DiscoveryService } from './discovery.service';

type MockRepo = {
  find: jest.Mock;
  findOne: jest.Mock;
  save: jest.Mock;
  create: jest.Mock;
  delete: jest.Mock;
};

function mockRepo(): MockRepo {
  return {
    find: jest.fn(),
    findOne: jest.fn(),
    save: jest.fn((entity: unknown) => Promise.resolve(entity)),
    create: jest.fn((values: unknown) => values),
    delete: jest.fn(),
  };
}

function hoursFor(open: string, close: string, restaurantId: string): OperatingHours[] {
  return [0, 1, 2, 3, 4, 5, 6].map(
    (dayOfWeek) =>
      ({
        id: `h-${restaurantId}-${dayOfWeek}`,
        restaurantId,
        dayOfWeek,
        openTime: open,
        closeTime: close,
        isClosed: false,
      }) as OperatingHours,
  );
}

const moets = {
  id: 'r-moets',
  name: 'Moets Since 1965',
  address: 'Ground Floor, Outer Circle, Connaught Place, New Delhi 110002',
  cuisine: 'North Indian, Mughlai, Kebab, Seafood',
  priceForTwo: 2000,
  rating: '4.3',
  photos: [],
  status: 'approved',
  latitude: '28.6315',
  longitude: '77.2167',
  amenities: { alcohol: true, veg: true },
} as unknown as Restaurant;

const dramz = {
  id: 'r-dramz',
  name: 'Dramz Delhi',
  address: '1580/1, KD Marg, Mehrauli, New Delhi 110030',
  cuisine: 'Continental, European, Italian, North Indian, Asian, Awadhi',
  priceForTwo: 2800,
  rating: '4.1',
  photos: [],
  status: 'approved',
  latitude: undefined,
  longitude: undefined,
  amenities: { alcohol: true, veg: null },
} as unknown as Restaurant;

const brewtally = {
  id: 'r-brewtally',
  name: 'Brewtally Honest Brewery',
  address: 'M-11, Ground Floor, Middle Circle, Connaught Place, New Delhi',
  cuisine: 'North Indian, Italian, Mexican, Continental',
  priceForTwo: 2500,
  rating: '4.5',
  photos: [],
  status: 'approved',
  latitude: undefined,
  longitude: undefined,
  amenities: { alcohol: true, veg: null },
} as unknown as Restaurant;

const pending = {
  id: 'r-pending',
  name: 'Not Yet Approved',
  address: 'Somewhere, Delhi',
  cuisine: 'North Indian',
  priceForTwo: 1000,
  rating: '4.0',
  photos: [],
  status: 'pending',
  amenities: {},
} as unknown as Restaurant;

const liveOffer = {
  id: 'o-live',
  restaurantId: 'r-moets',
  type: 'flat_pct',
  value: '15.00',
  validFrom: new Date('2026-12-04T00:00:00Z'),
  validTo: new Date('2027-12-04T00:00:00Z'),
  terms: 'Pre-book offer',
  status: 'active',
} as Offer;

const expiredOffer = {
  ...liveOffer,
  id: 'o-expired',
  restaurantId: 'r-dramz',
  validFrom: new Date('2025-01-01T00:00:00Z'),
  validTo: new Date('2026-01-01T00:00:00Z'),
} as Offer;

/** Friday 20:30 IST — all three seed restaurants are open. */
const fridayEvening = new Date('2026-12-04T15:00:00Z');
/** Saturday 01:00 IST — Dramz/Brewtally (cross-midnight) open, Moets closed. */
const saturdayEarly = new Date('2026-12-04T19:30:00Z');

describe('DiscoveryService', () => {
  let restaurants: MockRepo;
  let hours: MockRepo;
  let menus: MockRepo;
  let dishes: MockRepo;
  let tables: MockRepo;
  let offers: MockRepo;
  let service: DiscoveryService;

  beforeEach(() => {
    restaurants = mockRepo();
    hours = mockRepo();
    menus = mockRepo();
    dishes = mockRepo();
    tables = mockRepo();
    offers = mockRepo();
    service = new DiscoveryService(
      restaurants as unknown as Repository<Restaurant>,
      hours as unknown as Repository<OperatingHours>,
      menus as unknown as Repository<Menu>,
      dishes as unknown as Repository<SetMenuDish>,
      tables as unknown as Repository<RestaurantTable>,
      offers as unknown as Repository<Offer>,
    );
    restaurants.find.mockResolvedValue([moets, dramz, brewtally]);
    hours.find.mockResolvedValue([
      ...hoursFor('11:00', '23:00', 'r-moets'),
      ...hoursFor('13:00', '01:00', 'r-dramz'),
      ...hoursFor('12:00', '01:00', 'r-brewtally'),
    ]);
    offers.find.mockResolvedValue([liveOffer, expiredOffer]);
  });

  describe('listRestaurants', () => {
    it('queries approved restaurants only', async () => {
      await service.listRestaurants({});
      expect(restaurants.find).toHaveBeenCalledWith({ where: { status: 'approved' } });
    });

    it('derives servesVeg/servesAlcohol from amenities (null veg = unknown)', async () => {
      const { items } = await service.listRestaurants({}, fridayEvening);
      const byId = new Map(items.map((i) => [i.id, i]));
      expect(byId.get('r-moets')?.servesVeg).toBe(true);
      expect(byId.get('r-moets')?.servesAlcohol).toBe(true);
      expect(byId.get('r-dramz')?.servesVeg).toBeNull();
      expect(byId.get('r-dramz')?.servesAlcohol).toBe(true);
    });

    it('marks hasActiveOffer only for offers live at `now`', async () => {
      const { items } = await service.listRestaurants({}, fridayEvening);
      const byId = new Map(items.map((i) => [i.id, i]));
      expect(byId.get('r-moets')?.hasActiveOffer).toBe(true);
      expect(byId.get('r-dramz')?.hasActiveOffer).toBe(false); // expired offer
      expect(byId.get('r-brewtally')?.hasActiveOffer).toBe(false);
    });

    it('filters by q across name, address and cuisine (case-insensitive)', async () => {
      const { items } = await service.listRestaurants({ q: 'mehrauli' }, fridayEvening);
      expect(items.map((i) => i.id)).toEqual(['r-dramz']);
      const byCuisine = await service.listRestaurants({ q: 'MEXICAN' }, fridayEvening);
      expect(byCuisine.items.map((i) => i.id)).toEqual(['r-brewtally']);
    });

    it('filters by cuisine substring', async () => {
      const { items } = await service.listRestaurants({ cuisine: 'mughlai' }, fridayEvening);
      expect(items.map((i) => i.id)).toEqual(['r-moets']);
    });

    it('veg=true keeps only verified-veg restaurants', async () => {
      const { items } = await service.listRestaurants({ veg: true }, fridayEvening);
      expect(items.map((i) => i.id)).toEqual(['r-moets']);
    });

    it('openNow=true at Saturday 01:00 IST keeps only cross-midnight restaurants', async () => {
      const { items } = await service.listRestaurants({ openNow: true }, saturdayEarly);
      expect(items.map((i) => i.id).sort()).toEqual(['r-brewtally', 'r-dramz']);
    });

    it('sort=distance needs lat/lng: located first with distanceKm, unlocated last', async () => {
      const { items } = await service.listRestaurants(
        { sort: 'distance', lat: 28.6315, lng: 77.2167 },
        fridayEvening,
      );
      expect(items[0].id).toBe('r-moets');
      expect(items[0].distanceKm).toBe(0);
      expect(
        items
          .slice(1)
          .map((i) => i.id)
          .sort(),
      ).toEqual(['r-brewtally', 'r-dramz']);
      expect(items[1].distanceKm).toBeUndefined();
      expect(items[2].distanceKm).toBeUndefined();
    });

    it('sort=rating puts the highest rated first', async () => {
      const { items } = await service.listRestaurants({ sort: 'rating' }, fridayEvening);
      expect(items.map((i) => i.id)).toEqual(['r-brewtally', 'r-moets', 'r-dramz']);
    });

    it('sort=name sorts alphabetically', async () => {
      const { items } = await service.listRestaurants({ sort: 'name' }, fridayEvening);
      expect(items.map((i) => i.name)).toEqual([
        'Brewtally Honest Brewery',
        'Dramz Delhi',
        'Moets Since 1965',
      ]);
    });

    it('paginates and reports meta', async () => {
      const page1 = await service.listRestaurants({ page: 1, limit: 2 }, fridayEvening);
      expect(page1.items).toHaveLength(2);
      expect(page1.meta).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 });
      const page2 = await service.listRestaurants({ page: 2, limit: 2 }, fridayEvening);
      expect(page2.items).toHaveLength(1);
      expect(page2.meta.page).toBe(2);
    });
  });

  describe('getRestaurantDetail', () => {
    beforeEach(() => {
      restaurants.findOne.mockResolvedValue(moets);
      hours.find.mockResolvedValue([
        { dayOfWeek: 6, openTime: '11:00', closeTime: '23:00', isClosed: false },
        { dayOfWeek: 0, openTime: '11:00', closeTime: '23:00', isClosed: false },
      ] as OperatingHours[]);
      tables.find.mockResolvedValue([
        { status: 'free' },
        { status: 'free' },
        { status: 'booked' },
      ] as RestaurantTable[]);
    });

    it('returns hours sorted by day, live offers only, and the table summary', async () => {
      const detail = await service.getRestaurantDetail('r-moets', fridayEvening);
      expect(detail.name).toBe('Moets Since 1965');
      expect(detail.servesVeg).toBe(true);
      expect(detail.operatingHours.map((h) => h.dayOfWeek)).toEqual([0, 6]);
      expect(detail.offers.map((o) => o.id)).toEqual(['o-live']);
      expect(detail.tableSummary).toEqual({ total: 3, free: 2 });
    });

    it('throws 404 for an unknown id', async () => {
      restaurants.findOne.mockResolvedValue(undefined);
      await expect(service.getRestaurantDetail('nope')).rejects.toThrow(NotFoundException);
    });

    it('throws 404 for a pending (not approved) restaurant', async () => {
      restaurants.findOne.mockResolvedValue(undefined);
      await expect(service.getRestaurantDetail('r-pending')).rejects.toThrow(NotFoundException);
      expect(restaurants.findOne).toHaveBeenCalledWith({
        where: { id: 'r-pending', status: 'approved' },
      });
    });
  });

  describe('getRestaurantMenu', () => {
    const fixedMenu = {
      id: 'm-set',
      restaurantId: 'r-moets',
      type: 'fixed_price',
      category: 'food',
      name: 'PLACEHOLDER — Set Menu',
      description: undefined,
      price: undefined,
      veg: undefined,
      available: true,
      timings: 'all day',
      photoUrl: undefined,
      status: 'approved',
    } as unknown as Menu;
    const alacarte = {
      id: 'm-ala',
      restaurantId: 'r-moets',
      type: 'a_la_carte',
      category: 'food',
      name: 'PLACEHOLDER — Butter Chicken',
      description: undefined,
      price: undefined,
      veg: false,
      available: true,
      timings: undefined,
      photoUrl: undefined,
      status: 'approved',
    } as unknown as Menu;

    beforeEach(() => {
      restaurants.findOne.mockResolvedValue(moets);
      menus.find.mockResolvedValue([alacarte, fixedMenu]);
      dishes.find.mockResolvedValue([
        { setMenuId: 'm-set', dishName: 'PLACEHOLDER — Paneer Tikka', dishOrder: 2 },
        { setMenuId: 'm-set', dishName: 'PLACEHOLDER — Butter Chicken', dishOrder: 1 },
      ] as SetMenuDish[]);
    });

    it('returns fixed-price first with dishes sorted by dishOrder, no dishes on a-la-carte', async () => {
      const menu = await service.getRestaurantMenu('r-moets');
      expect(menu[0].type).toBe('fixed_price');
      expect(menu[0].dishes?.map((d) => d.dishName)).toEqual([
        'PLACEHOLDER — Butter Chicken',
        'PLACEHOLDER — Paneer Tikka',
      ]);
      expect(menu[1].type).toBe('a_la_carte');
      expect(menu[1].dishes).toBeUndefined();
      expect(menu[1].price).toBeNull();
    });

    it('queries approved menus only and throws 404 for an unknown restaurant', async () => {
      await service.getRestaurantMenu('r-moets');
      expect(menus.find).toHaveBeenCalledWith({
        where: { restaurantId: 'r-moets', status: 'approved' },
      });
      restaurants.findOne.mockResolvedValue(undefined);
      await expect(service.getRestaurantMenu('nope')).rejects.toThrow(NotFoundException);
    });
  });

  describe('admin', () => {
    it('lists restaurants with the status filter', async () => {
      restaurants.find.mockResolvedValue([pending]);
      const rows = await service.listRestaurantsForAdmin('pending');
      expect(rows).toEqual([pending]);
      expect(restaurants.find).toHaveBeenCalledWith({
        where: { status: 'pending' },
        order: { name: 'ASC' },
      });
    });

    it('approveRestaurant flips status to approved and saves', async () => {
      restaurants.findOne.mockResolvedValue({ ...pending });
      const saved = await service.approveRestaurant('r-pending');
      expect(saved.status).toBe('approved');
      expect(restaurants.save).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'r-pending', status: 'approved' }),
      );
    });

    it('rejectRestaurant flips status to rejected and saves', async () => {
      restaurants.findOne.mockResolvedValue({ ...pending });
      const saved = await service.rejectRestaurant('r-pending', 'Missing FSSAI licence');
      expect(saved.status).toBe('rejected');
    });

    it('approve/reject throw 404 when the restaurant does not exist', async () => {
      restaurants.findOne.mockResolvedValue(undefined);
      await expect(service.approveRestaurant('nope')).rejects.toThrow(NotFoundException);
      await expect(service.rejectRestaurant('nope', 'x')).rejects.toThrow(NotFoundException);
    });

    it('lists menus with the status filter', async () => {
      menus.find.mockResolvedValue([]);
      await service.listMenusForAdmin('pending');
      expect(menus.find).toHaveBeenCalledWith({
        where: { status: 'pending' },
        order: { name: 'ASC' },
      });
    });

    it('approveMenu / rejectMenu flip status and 404 when missing', async () => {
      const menu = { id: 'm-1', status: 'pending' } as Menu;
      menus.findOne.mockResolvedValue({ ...menu });
      expect((await service.approveMenu('m-1')).status).toBe('approved');
      menus.findOne.mockResolvedValue({ ...menu });
      expect((await service.rejectMenu('m-1', 'Wrong price')).status).toBe('rejected');
      menus.findOne.mockResolvedValue(undefined);
      await expect(service.approveMenu('nope')).rejects.toThrow(NotFoundException);
      await expect(service.rejectMenu('nope', 'x')).rejects.toThrow(NotFoundException);
    });
  });
});
