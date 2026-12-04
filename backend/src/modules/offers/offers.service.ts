import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { parsePagination } from '../../common/utils/pagination.util';
import { Offer } from '../../database/entities/offer.entity';
import { Restaurant } from '../../database/entities/restaurant.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import {
  paginateItems,
  requireRestaurantManageAccess,
  requireSuperAdmin,
} from './helpers/lane2-helpers';
import type { CreateOfferDto, UpdateOfferDto } from './dto/offer.dto';
import { OFFER_TYPES } from './dto/offer.dto';

export const OFFER_TYPE_VALUES: readonly string[] = OFFER_TYPES;

/** True when an offer is live right now (active + inside its window). */
export function isOfferLive(offer: Offer, now: Date = new Date()): boolean {
  if (offer.status !== 'active') return false;
  return new Date(offer.validFrom) <= now && now <= new Date(offer.validTo);
}

function validateOfferWindow(validFrom: Date, validTo: Date): void {
  if (validTo < validFrom) {
    throw new BadRequestException('validTo must be on or after validFrom');
  }
}

function validateOfferValue(type: string, value: number): void {
  if (!OFFER_TYPE_VALUES.includes(type)) {
    throw new BadRequestException('type must be one of ' + OFFER_TYPE_VALUES.join(', '));
  }
  if (!(value > 0)) throw new BadRequestException('value must be greater than 0');
  if (type === 'flat_pct' && value > 100) {
    throw new BadRequestException('flat_pct value must be between 0 and 100');
  }
}

/**
 * Offers management — blueprint §14 item 12, on the EXISTING Offers
 * table. Discovery already shows live offers in the restaurant
 * detail; this module adds the standalone customer list plus the
 * restaurant-admin / super-admin management endpoints.
 */
@Injectable()
export class OffersService {
  constructor(
    @InjectRepository(Offer)
    private readonly offers: Repository<Offer>,
    @InjectRepository(Restaurant)
    private readonly restaurants: Repository<Restaurant>,
  ) {}

  /** Customer-facing list for one restaurant — paginated {items, meta}. */
  async listPublic(
    restaurantId: string,
    query: { status?: string; repeatCustomer?: string; page?: string; limit?: string },
    now: Date = new Date(),
  ): Promise<{ items: Offer[]; meta: { total: number; page: number; limit: number } }> {
    const restaurant = await this.restaurants.findOne({ where: { id: restaurantId } });
    if (!restaurant) throw new NotFoundException('Restaurant ' + restaurantId + ' not found');
    const { page, limit } = parsePagination(query);
    let rows = await this.offers.find({ where: { restaurantId } });
    if (query.status) rows = rows.filter((o) => o.status === query.status);
    else rows = rows.filter((o) => isOfferLive(o, now));
    if (query.repeatCustomer !== undefined) {
      const want = query.repeatCustomer === 'true';
      rows = rows.filter((o) => o.repeatCustomer === want);
    }
    rows.sort((a, b) => new Date(a.validFrom).getTime() - new Date(b.validFrom).getTime());
    return paginateItems(rows, page, limit);
  }

  /**
   * Customer-facing list across ALL restaurants — paginated
   * `{items, meta}`. The app's Offers screen has no restaurant in
   * context, so it needs this global live list (the per-restaurant
   * list above cannot serve it).
   */
  async listAllLive(
    query: { status?: string; repeatCustomer?: string; page?: string; limit?: string },
    now: Date = new Date(),
  ): Promise<{ items: Offer[]; meta: { total: number; page: number; limit: number } }> {
    const { page, limit } = parsePagination(query);
    let rows = await this.offers.find();
    if (query.status) rows = rows.filter((o) => o.status === query.status);
    else rows = rows.filter((o) => isOfferLive(o, now));
    if (query.repeatCustomer !== undefined) {
      const want = query.repeatCustomer === 'true';
      rows = rows.filter((o) => o.repeatCustomer === want);
    }
    rows.sort((a, b) => new Date(a.validFrom).getTime() - new Date(b.validFrom).getTime());
    return paginateItems(rows, page, limit);
  }

  /** Admin list for one restaurant — bare array (wire rule). */
  async listForRestaurant(restaurantId: string, user: JwtPayload): Promise<Offer[]> {
    const id = await requireRestaurantManageAccess(this.restaurants, restaurantId, user);
    return this.offers.find({ where: { restaurantId: id } });
  }

  /** Super-admin list of all offers — bare array. */
  async listAll(user: JwtPayload, restaurantId?: string): Promise<Offer[]> {
    requireSuperAdmin(user);
    if (restaurantId) return this.offers.find({ where: { restaurantId } });
    return this.offers.find();
  }

  async create(restaurantId: string, dto: CreateOfferDto, user: JwtPayload): Promise<Offer> {
    const id = await requireRestaurantManageAccess(this.restaurants, restaurantId, user);
    validateOfferValue(dto.type, dto.value);
    const validFrom = new Date(dto.validFrom);
    const validTo = new Date(dto.validTo);
    validateOfferWindow(validFrom, validTo);
    const offer = this.offers.create({
      restaurantId: id,
      type: dto.type,
      value: String(dto.value),
      validFrom,
      validTo,
      terms: dto.terms,
      status: 'active',
      repeatCustomer: dto.repeatCustomer ?? false,
    });
    return this.offers.save(offer);
  }

  async update(
    restaurantId: string,
    offerId: string,
    dto: UpdateOfferDto,
    user: JwtPayload,
  ): Promise<Offer> {
    const id = await requireRestaurantManageAccess(this.restaurants, restaurantId, user);
    const offer = await this.offers.findOne({ where: { id: offerId, restaurantId: id } });
    if (!offer) throw new NotFoundException('Offer ' + offerId + ' not found');
    const type = dto.type ?? offer.type;
    const value = dto.value ?? Number(offer.value);
    validateOfferValue(type, value);
    const validFrom = dto.validFrom ? new Date(dto.validFrom) : new Date(offer.validFrom);
    const validTo = dto.validTo ? new Date(dto.validTo) : new Date(offer.validTo);
    validateOfferWindow(validFrom, validTo);
    offer.type = type;
    offer.value = String(value);
    offer.validFrom = validFrom;
    offer.validTo = validTo;
    if (dto.terms !== undefined) offer.terms = dto.terms;
    if (dto.repeatCustomer !== undefined) offer.repeatCustomer = dto.repeatCustomer;
    return this.offers.save(offer);
  }

  /** Expire an offer — sets status inactive (the row is kept). */
  async expire(restaurantId: string, offerId: string, user: JwtPayload): Promise<Offer> {
    const id = await requireRestaurantManageAccess(this.restaurants, restaurantId, user);
    const offer = await this.offers.findOne({ where: { id: offerId, restaurantId: id } });
    if (!offer) throw new NotFoundException('Offer ' + offerId + ' not found');
    offer.status = 'inactive';
    return this.offers.save(offer);
  }
}
