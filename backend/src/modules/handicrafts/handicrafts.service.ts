import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { parsePagination } from '../../common/utils/pagination.util';
import { HandicraftItem } from '../../database/entities/handicraft-item.entity';
import { HandicraftStore } from '../../database/entities/handicraft-store.entity';
import { PartnerDiscount } from '../../database/entities/partner-discount.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import { paginateItems, round2 } from '../offers/helpers/lane2-helpers';
import type {
  ApplyDiscountDto,
  CreateDiscountDto,
  CreateItemDto,
  CreateStoreDto,
  UpdateItemDto,
  UpdateStoreDto,
} from './dto/handicraft.dto';

/** Public view of a store — ownerContact is NEVER included. */
export type PublicStore = Omit<HandicraftStore, 'ownerContact'>;

function toPublicStore(store: HandicraftStore): PublicStore {
  const { ownerContact: _ownerContact, ...rest } = store;
  void _ownerContact;
  return rest;
}

export function calculateDiscountedPrice(
  type: string,
  value: number,
  price: number,
): { discountAmount: number; finalPrice: number } {
  if (!(price > 0)) throw new BadRequestException('price must be greater than 0');
  let discountAmount: number;
  if (type === 'flat_pct') {
    if (value < 0 || value > 100) throw new BadRequestException('flat_pct value must be 0-100');
    discountAmount = round2((price * value) / 100);
  } else if (type === 'flat_amt') {
    if (value < 0) throw new BadRequestException('flat_amt value cannot be negative');
    discountAmount = round2(Math.min(value, price));
  } else {
    throw new BadRequestException("type must be 'flat_pct' or 'flat_amt'");
  }
  return { discountAmount, finalPrice: round2(price - discountAmount) };
}

/**
 * Handicrafts — blueprint §4, §11. Stores (approval flow), item
 * catalog, partner discounts. No cart, no checkout, no payment flow
 * for handicrafts — the apply endpoint only validates a discount,
 * increments redemptions, and returns the discounted price.
 */
@Injectable()
export class HandicraftsService {
  constructor(
    @InjectRepository(HandicraftStore)
    private readonly stores: Repository<HandicraftStore>,
    @InjectRepository(HandicraftItem)
    private readonly items: Repository<HandicraftItem>,
    @InjectRepository(PartnerDiscount)
    private readonly discounts: Repository<PartnerDiscount>,
  ) {}

  // ---------------------------------------------------------- stores
  async listPublicStores(query: { page?: string; limit?: string }): Promise<{
    items: PublicStore[];
    meta: { total: number; page: number; limit: number };
  }> {
    const { page, limit } = parsePagination(query);
    const all = await this.stores.find({ where: { status: 'approved' } });
    // Filter in code as well as in the query: only approved stores are public.
    const rows = all.filter((s) => s.status === 'approved');
    rows.sort((a, b) => a.name.localeCompare(b.name));
    const paged = paginateItems(rows, page, limit);
    return { items: paged.items.map(toPublicStore), meta: paged.meta };
  }

  async listAdminStores(user: JwtPayload): Promise<PublicStore[]> {
    if (user.role !== 'super_admin') {
      throw new ForbiddenException('Only a super admin can list all stores');
    }
    const rows = await this.stores.find();
    return rows.map(toPublicStore);
  }

  async getStore(id: string, user?: JwtPayload): Promise<PublicStore> {
    const store = await this.stores.findOne({ where: { id } });
    if (!store) throw new NotFoundException('Store ' + id + ' not found');
    const isOwner = user !== undefined && store.adminUserId === user.sub;
    if (store.status !== 'approved' && !isOwner && user?.role !== 'super_admin') {
      throw new NotFoundException('Store ' + id + ' not found');
    }
    return toPublicStore(store);
  }

  async createStore(dto: CreateStoreDto, user: JwtPayload): Promise<PublicStore> {
    const store = this.stores.create({
      name: dto.name,
      address: dto.address,
      latitude: dto.latitude === undefined ? undefined : String(dto.latitude),
      longitude: dto.longitude === undefined ? undefined : String(dto.longitude),
      photos: dto.photos ?? [],
      ownerContact: dto.ownerContact,
      status: 'pending',
      adminUserId: user.sub,
    });
    return toPublicStore(await this.stores.save(store));
  }

  private async requireStoreOwnerOrSuperAdmin(
    id: string,
    user: JwtPayload,
  ): Promise<HandicraftStore> {
    const store = await this.stores.findOne({ where: { id } });
    if (!store) throw new NotFoundException('Store ' + id + ' not found');
    if (user.role === 'super_admin' || store.adminUserId === user.sub) return store;
    throw new ForbiddenException('You do not own this store');
  }

  async updateStore(id: string, dto: UpdateStoreDto, user: JwtPayload): Promise<PublicStore> {
    const store = await this.requireStoreOwnerOrSuperAdmin(id, user);
    if (dto.name !== undefined) store.name = dto.name;
    if (dto.address !== undefined) store.address = dto.address;
    if (dto.latitude !== undefined) store.latitude = String(dto.latitude);
    if (dto.longitude !== undefined) store.longitude = String(dto.longitude);
    if (dto.photos !== undefined) store.photos = dto.photos;
    return toPublicStore(await this.stores.save(store));
  }

  async approveStore(id: string, user: JwtPayload): Promise<PublicStore> {
    if (user.role !== 'super_admin') {
      throw new ForbiddenException('Only a super admin can approve stores');
    }
    const store = await this.stores.findOne({ where: { id } });
    if (!store) throw new NotFoundException('Store ' + id + ' not found');
    store.status = 'approved';
    return toPublicStore(await this.stores.save(store));
  }

  async rejectStore(id: string, user: JwtPayload): Promise<PublicStore> {
    if (user.role !== 'super_admin') {
      throw new ForbiddenException('Only a super admin can reject stores');
    }
    const store = await this.stores.findOne({ where: { id } });
    if (!store) throw new NotFoundException('Store ' + id + ' not found');
    store.status = 'rejected';
    return toPublicStore(await this.stores.save(store));
  }

  // ----------------------------------------------------------- items
  async listItems(
    storeId: string,
    query: { page?: string; limit?: string; all?: string },
    user?: JwtPayload,
  ): Promise<{ items: HandicraftItem[]; meta: { total: number; page: number; limit: number } }> {
    const store = await this.stores.findOne({ where: { id: storeId } });
    if (!store) throw new NotFoundException('Store ' + storeId + ' not found');
    const isOwner = user !== undefined && store.adminUserId === user.sub;
    const privileged = isOwner || user?.role === 'super_admin';
    if (store.status !== 'approved' && !privileged) {
      throw new NotFoundException('Store ' + storeId + ' not found');
    }
    const { page, limit } = parsePagination(query);
    let rows = await this.items.find({ where: { storeId } });
    if (!(query.all === 'true' && privileged)) rows = rows.filter((i) => i.available);
    rows.sort((a, b) => a.name.localeCompare(b.name));
    return paginateItems(rows, page, limit);
  }

  /**
   * One item by id — the app's item-detail screen. Same visibility as
   * listItems: an unapproved store's items are visible only to the
   * store owner and super admin, and an unavailable item only to them.
   */
  async getItem(id: string, user?: JwtPayload): Promise<HandicraftItem> {
    const item = await this.items.findOne({ where: { id } });
    if (!item) throw new NotFoundException('Item ' + id + ' not found');
    const store = await this.stores.findOne({ where: { id: item.storeId } });
    if (!store) throw new NotFoundException('Item ' + id + ' not found');
    const isOwner = user !== undefined && store.adminUserId === user.sub;
    const privileged = isOwner || user?.role === 'super_admin';
    if ((store.status !== 'approved' || !item.available) && !privileged) {
      throw new NotFoundException('Item ' + id + ' not found');
    }
    return item;
  }

  async createItem(storeId: string, dto: CreateItemDto, user: JwtPayload): Promise<HandicraftItem> {
    await this.requireStoreOwnerOrSuperAdmin(storeId, user);
    const item = this.items.create({
      storeId,
      name: dto.name,
      description: dto.description,
      price: dto.price,
      photo: dto.photo,
      stock: dto.stock ?? 0,
      available: dto.available ?? true,
    });
    return this.items.save(item);
  }

  async updateItem(itemId: string, dto: UpdateItemDto, user: JwtPayload): Promise<HandicraftItem> {
    const item = await this.items.findOne({ where: { id: itemId } });
    if (!item) throw new NotFoundException('Item ' + itemId + ' not found');
    await this.requireStoreOwnerOrSuperAdmin(item.storeId, user);
    if (dto.name !== undefined) item.name = dto.name;
    if (dto.description !== undefined) item.description = dto.description;
    if (dto.price !== undefined) item.price = dto.price;
    if (dto.photo !== undefined) item.photo = dto.photo;
    if (dto.stock !== undefined) item.stock = dto.stock;
    if (dto.available !== undefined) item.available = dto.available;
    return this.items.save(item);
  }

  async deleteItem(itemId: string, user: JwtPayload): Promise<{ deleted: boolean }> {
    const item = await this.items.findOne({ where: { id: itemId } });
    if (!item) throw new NotFoundException('Item ' + itemId + ' not found');
    await this.requireStoreOwnerOrSuperAdmin(item.storeId, user);
    await this.items.delete(itemId);
    return { deleted: true };
  }

  // ------------------------------------------------------- discounts
  async listDiscounts(
    storeId: string,
    query: { all?: string },
    user?: JwtPayload,
    now: Date = new Date(),
  ): Promise<PartnerDiscount[]> {
    const store = await this.stores.findOne({ where: { id: storeId } });
    if (!store) throw new NotFoundException('Store ' + storeId + ' not found');
    const isOwner = user !== undefined && store.adminUserId === user.sub;
    const privileged = isOwner || user?.role === 'super_admin';
    if (store.status !== 'approved' && !privileged) {
      throw new NotFoundException('Store ' + storeId + ' not found');
    }
    let rows = await this.discounts.find({ where: { storeId } });
    if (!(query.all === 'true' && privileged)) {
      rows = rows.filter(
        (d) => d.status === 'active' && new Date(d.validFrom) <= now && now <= new Date(d.validTo),
      );
    }
    return rows;
  }

  async createDiscount(
    storeId: string,
    dto: CreateDiscountDto,
    user: JwtPayload,
  ): Promise<PartnerDiscount> {
    await this.requireStoreOwnerOrSuperAdmin(storeId, user);
    if (dto.type === 'flat_pct' && dto.value > 100) {
      throw new BadRequestException('flat_pct value must be between 0 and 100');
    }
    const validFrom = new Date(dto.validFrom);
    const validTo = new Date(dto.validTo);
    if (validTo < validFrom) {
      throw new BadRequestException('validTo must be on or after validFrom');
    }
    const discount = this.discounts.create({
      storeId,
      type: dto.type,
      value: String(dto.value),
      terms: dto.terms,
      validFrom,
      validTo,
      redemptions: 0,
      status: 'active',
    });
    return this.discounts.save(discount);
  }

  /**
   * Validate a discount and apply it to a price: increments the
   * redemptions count and returns the discounted price. No cart,
   * no payment — the customer pays the store directly.
   */
  async applyDiscount(
    id: string,
    dto: ApplyDiscountDto,
    now: Date = new Date(),
  ): Promise<{
    discountId: string;
    storeId: string;
    type: string;
    value: string;
    originalPrice: number;
    discountAmount: number;
    finalPrice: number;
    redemptions: number;
  }> {
    const discount = await this.discounts.findOne({ where: { id } });
    if (!discount) throw new NotFoundException('Discount ' + id + ' not found');
    if (discount.status !== 'active') {
      throw new BadRequestException('Discount is not active');
    }
    if (now < new Date(discount.validFrom) || now > new Date(discount.validTo)) {
      throw new BadRequestException('Discount is not valid right now');
    }
    const { discountAmount, finalPrice } = calculateDiscountedPrice(
      discount.type,
      Number(discount.value),
      dto.price,
    );
    discount.redemptions += 1;
    const saved = await this.discounts.save(discount);
    return {
      discountId: saved.id,
      storeId: saved.storeId,
      type: saved.type,
      value: saved.value,
      originalPrice: dto.price,
      discountAmount,
      finalPrice,
      redemptions: saved.redemptions,
    };
  }
}
