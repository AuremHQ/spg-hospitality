import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { parsePagination } from '../../common/utils/pagination.util';
import { Menu } from '../../database/entities/menu.entity';
import { Offer } from '../../database/entities/offer.entity';
import { OperatingHours } from '../../database/entities/operating-hours.entity';
import { Restaurant } from '../../database/entities/restaurant.entity';
import { SetMenuDish } from '../../database/entities/set-menu-dish.entity';
import { RestaurantTable } from '../../database/entities/table.entity';
import type { ListRestaurantsDto } from './dto/list-restaurants.dto';
import type {
  CreateMenuItemDto,
  CreateRestaurantDto,
  UpdateRestaurantDto,
} from './dto/admin-restaurant.dto';
import { isOpenAt } from './logic/open-now';
import { sortByDistance } from './logic/proximity';
import type { OperatingHoursRow } from './logic/types';

export interface RestaurantListItem {
  id: string;
  name: string;
  address: string;
  cuisine: string | null;
  priceForTwo: number | null;
  rating: number | null;
  photos: Record<string, unknown>[] | Record<string, unknown>;
  status: string;
  latitude: number | null;
  longitude: number | null;
  servesVeg: boolean | null;
  servesAlcohol: boolean;
  hasActiveOffer: boolean;
  isOpenNow: boolean;
  distanceKm?: number;
}

export interface RestaurantDetail extends Omit<
  RestaurantListItem,
  'hasActiveOffer' | 'isOpenNow' | 'distanceKm'
> {
  operatingHours: Array<{
    dayOfWeek: number;
    openTime: string | null;
    closeTime: string | null;
    isClosed: boolean;
  }>;
  offers: Array<{
    id: string;
    type: string;
    value: string;
    validFrom: Date;
    validTo: Date;
    terms: string | null;
    status: string;
  }>;
  tableSummary: { total: number; free: number };
}

export interface MenuItem {
  id: string;
  type: string;
  category: string;
  name: string;
  description: string | null;
  price: number | null;
  veg: boolean | null;
  available: boolean;
  timings: string | null;
  photoUrl: string | null;
  status: string;
  dishes?: Array<{ dishName: string; dishOrder: number }>;
}

export interface ListMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/** Amenities is jsonb — the Phase 0 default is '[]', so it can arrive as an array. */
function readAmenities(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return {};
}

function servesVegOf(amenities: Record<string, unknown>): boolean | null {
  const value = amenities['veg'];
  return typeof value === 'boolean' ? value : null;
}

function servesAlcoholOf(amenities: Record<string, unknown>): boolean {
  return amenities['alcohol'] === true;
}

function toNumberOrNull(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  const n = typeof raw === 'number' ? raw : parseFloat(raw);
  return Number.isFinite(n) ? n : null;
}

function isOfferLive(offer: Offer, now: Date): boolean {
  if (offer.status !== 'active') return false;
  const from = new Date(offer.validFrom).getTime();
  const to = new Date(offer.validTo).getTime();
  const at = now.getTime();
  return from <= at && at <= to;
}

function hoursRows(hours: OperatingHours[]): OperatingHoursRow[] {
  return hours.map((h) => ({
    restaurant_id: h.restaurantId,
    day_of_week: h.dayOfWeek,
    open_time: h.openTime ?? '',
    close_time: h.closeTime ?? '',
    is_closed: h.isClosed,
  }));
}

@Injectable()
export class DiscoveryService {
  private readonly logger = new Logger(DiscoveryService.name);

  constructor(
    @InjectRepository(Restaurant)
    private readonly restaurants: Repository<Restaurant>,
    @InjectRepository(OperatingHours)
    private readonly hours: Repository<OperatingHours>,
    @InjectRepository(Menu)
    private readonly menus: Repository<Menu>,
    @InjectRepository(SetMenuDish)
    private readonly dishes: Repository<SetMenuDish>,
    @InjectRepository(RestaurantTable)
    private readonly tables: Repository<RestaurantTable>,
    @InjectRepository(Offer)
    private readonly offers: Repository<Offer>,
  ) {}

  /** Public listing — approved restaurants only (blueprint §4). */
  async listRestaurants(
    query: ListRestaurantsDto,
    now: Date = new Date(),
  ): Promise<{ items: RestaurantListItem[]; meta: ListMeta }> {
    const { page, limit } = parsePagination({ page: query.page, limit: query.limit });
    const restaurants = await this.restaurants.find({ where: { status: 'approved' } });
    const ids = restaurants.map((r) => r.id);
    const hours = ids.length > 0 ? await this.hours.find({ where: { restaurantId: In(ids) } }) : [];
    const offers =
      ids.length > 0
        ? await this.offers.find({ where: { restaurantId: In(ids), status: 'active' } })
        : [];

    let items: RestaurantListItem[] = restaurants.map((r) => {
      const amenities = readAmenities(r.amenities);
      const rows = hoursRows(hours.filter((h) => h.restaurantId === r.id));
      return {
        id: r.id,
        name: r.name,
        address: r.address,
        cuisine: r.cuisine ?? null,
        priceForTwo: r.priceForTwo ?? null,
        rating: toNumberOrNull(r.rating),
        photos: r.photos,
        status: r.status,
        latitude: toNumberOrNull(r.latitude),
        longitude: toNumberOrNull(r.longitude),
        servesVeg: servesVegOf(amenities),
        servesAlcohol: servesAlcoholOf(amenities),
        hasActiveOffer: offers.some((o) => o.restaurantId === r.id && isOfferLive(o, now)),
        isOpenNow: isOpenAt(rows, now),
      };
    });

    if (query.q) {
      const q = query.q.toLowerCase();
      items = items.filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          i.address.toLowerCase().includes(q) ||
          (i.cuisine ?? '').toLowerCase().includes(q),
      );
    }
    if (query.cuisine) {
      const cuisine = query.cuisine.toLowerCase();
      items = items.filter((i) => (i.cuisine ?? '').toLowerCase().includes(cuisine));
    }
    if (query.veg === true) items = items.filter((i) => i.servesVeg === true);
    if (query.alcohol === true) items = items.filter((i) => i.servesAlcohol === true);
    if (query.openNow === true) items = items.filter((i) => i.isOpenNow);

    const hasLocation = query.lat !== undefined && query.lng !== undefined;
    if (query.sort === 'distance' && hasLocation) {
      const lat = query.lat as number;
      const lng = query.lng as number;
      items = sortByDistance(items, lat, lng).map(({ item, distance_km }) => ({
        ...item,
        distanceKm: distance_km === null ? undefined : Math.round(distance_km * 100) / 100,
      }));
    } else if (query.sort === 'name') {
      items = [...items].sort((a, b) => a.name.localeCompare(b.name));
    } else {
      // Default and 'rating': highest rated first, unrated last.
      items = [...items].sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));
    }

    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const start = (page - 1) * limit;
    return { items: items.slice(start, start + limit), meta: { page, limit, total, totalPages } };
  }

  /** Public detail — approved restaurants only, with hours, live offers, tables. */
  async getRestaurantDetail(id: string, now: Date = new Date()): Promise<RestaurantDetail> {
    const restaurant = await this.restaurants.findOne({
      where: { id, status: 'approved' },
    });
    if (!restaurant) throw new NotFoundException(`Restaurant ${id} not found`);
    const amenities = readAmenities(restaurant.amenities);
    const hours = await this.hours.find({ where: { restaurantId: id } });
    const offers = await this.offers.find({ where: { restaurantId: id, status: 'active' } });
    const tables = await this.tables.find({ where: { restaurantId: id } });
    return {
      id: restaurant.id,
      name: restaurant.name,
      address: restaurant.address,
      cuisine: restaurant.cuisine ?? null,
      priceForTwo: restaurant.priceForTwo ?? null,
      rating: toNumberOrNull(restaurant.rating),
      photos: restaurant.photos,
      status: restaurant.status,
      latitude: toNumberOrNull(restaurant.latitude),
      longitude: toNumberOrNull(restaurant.longitude),
      servesVeg: servesVegOf(amenities),
      servesAlcohol: servesAlcoholOf(amenities),
      operatingHours: [...hours]
        .sort((a, b) => a.dayOfWeek - b.dayOfWeek)
        .map((h) => ({
          dayOfWeek: h.dayOfWeek,
          openTime: h.openTime ?? null,
          closeTime: h.closeTime ?? null,
          isClosed: h.isClosed,
        })),
      offers: offers
        .filter((o) => isOfferLive(o, now))
        .map((o) => ({
          id: o.id,
          type: o.type,
          value: o.value,
          validFrom: new Date(o.validFrom),
          validTo: new Date(o.validTo),
          terms: o.terms ?? null,
          status: o.status,
        })),
      tableSummary: {
        total: tables.length,
        free: tables.filter((t) => t.status === 'free').length,
      },
    };
  }

  /** Public menu — approved menus only; set-menu dishes on fixed-price menus. */
  async getRestaurantMenu(id: string): Promise<MenuItem[]> {
    const restaurant = await this.restaurants.findOne({
      where: { id, status: 'approved' },
    });
    if (!restaurant) throw new NotFoundException(`Restaurant ${id} not found`);
    const menus = await this.menus.find({
      where: { restaurantId: id, status: 'approved' },
    });
    const fixedIds = menus.filter((m) => m.type === 'fixed_price').map((m) => m.id);
    const dishes =
      fixedIds.length > 0 ? await this.dishes.find({ where: { setMenuId: In(fixedIds) } }) : [];
    return [...menus]
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === 'fixed_price' ? -1 : 1;
        return a.name.localeCompare(b.name);
      })
      .map((m) => {
        const item: MenuItem = {
          id: m.id,
          type: m.type,
          category: m.category,
          name: m.name,
          description: m.description ?? null,
          price: m.price ?? null,
          veg: m.veg ?? null,
          available: m.available,
          timings: m.timings ?? null,
          photoUrl: m.photoUrl ?? null,
          status: m.status,
        };
        if (m.type === 'fixed_price') {
          item.dishes = dishes
            .filter((d) => d.setMenuId === m.id)
            .sort((a, b) => a.dishOrder - b.dishOrder)
            .map((d) => ({ dishName: d.dishName, dishOrder: d.dishOrder }));
        }
        return item;
      });
  }

  // ---- Admin (super_admin only, enforced by the controller guard) ----

  async listRestaurantsForAdmin(status?: string): Promise<Restaurant[]> {
    return this.restaurants.find({
      where: status ? { status } : {},
      order: { name: 'ASC' },
    });
  }

  async approveRestaurant(id: string): Promise<Restaurant> {
    const restaurant = await this.restaurants.findOne({ where: { id } });
    if (!restaurant) throw new NotFoundException(`Restaurant ${id} not found`);
    restaurant.status = 'approved';
    return this.restaurants.save(restaurant);
  }

  async rejectRestaurant(id: string, reason: string): Promise<Restaurant> {
    const restaurant = await this.restaurants.findOne({ where: { id } });
    if (!restaurant) throw new NotFoundException(`Restaurant ${id} not found`);
    this.logger.log(`Restaurant ${id} rejected: ${reason}`);
    restaurant.status = 'rejected';
    return this.restaurants.save(restaurant);
  }

  async listMenusForAdmin(status?: string): Promise<Menu[]> {
    return this.menus.find({
      where: status ? { status } : {},
      order: { name: 'ASC' },
    });
  }

  async approveMenu(id: string): Promise<Menu> {
    const menu = await this.menus.findOne({ where: { id } });
    if (!menu) throw new NotFoundException(`Menu ${id} not found`);
    menu.status = 'approved';
    return this.menus.save(menu);
  }

  /** Super-admin adds a restaurant directly — live (approved) at once. */
  async createRestaurantForAdmin(dto: CreateRestaurantDto): Promise<Restaurant> {
    const restaurant = this.restaurants.create({ ...dto, status: 'approved' });
    const saved = await this.restaurants.save(restaurant);
    this.logger.log(`Restaurant ${saved.id} created by admin`);
    return saved;
  }

  async updateRestaurantForAdmin(
    id: string,
    dto: UpdateRestaurantDto,
  ): Promise<Restaurant> {
    const restaurant = await this.restaurants.findOne({ where: { id } });
    if (!restaurant) throw new NotFoundException(`Restaurant ${id} not found`);
    Object.assign(restaurant, dto);
    return this.restaurants.save(restaurant);
  }

  /** Super-admin adds a priced menu item — live (approved) at once. */
  async createMenuItemForAdmin(
    restaurantId: string,
    dto: CreateMenuItemDto,
  ): Promise<Menu> {
    const restaurant = await this.restaurants.findOne({
      where: { id: restaurantId },
    });
    if (!restaurant) {
      throw new NotFoundException(`Restaurant ${restaurantId} not found`);
    }
    const menu = this.menus.create({
      restaurantId,
      name: dto.name,
      description: dto.description,
      price: dto.price,
      type: dto.type ?? 'a_la_carte',
      category: dto.category ?? 'food',
      veg: dto.veg,
      photoUrl: dto.photoUrl,
      available: true,
      status: 'approved',
    });
    return this.menus.save(menu);
  }

  async rejectMenu(id: string, reason: string): Promise<Menu> {
    const menu = await this.menus.findOne({ where: { id } });
    if (!menu) throw new NotFoundException(`Menu ${id} not found`);
    this.logger.log(`Menu ${id} rejected: ${reason}`);
    menu.status = 'rejected';
    return this.menus.save(menu);
  }
}
