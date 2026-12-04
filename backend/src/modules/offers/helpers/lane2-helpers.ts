import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { Repository } from 'typeorm';
import { resolveRestaurantId } from '../../../common/helpers/resolve-restaurant';
import type { Restaurant } from '../../../database/entities/restaurant.entity';
import type { JwtPayload } from '../../auth/jwt.strategy';

/**
 * Shared Lane 2 helpers (Phase 6). Lives under offers/ so no file
 * outside Lane 2 ownership is touched; sibling Lane 2 modules import
 * it from here.
 */

/** Calendar-date string (YYYY-MM-DD) from a Date — UTC getters only. */
export function utcDateString(d: Date | string): string {
  const dt = d instanceof Date ? d : new Date(d);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

/** Round a rupee amount to paise. */
export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Slice an in-memory list into the customer-facing {items, meta} shape. */
export function paginateItems<T>(
  items: T[],
  page: number,
  limit: number,
): { items: T[]; meta: { total: number; page: number; limit: number } } {
  const total = items.length;
  const start = (page - 1) * limit;
  return { items: items.slice(start, start + limit), meta: { total, page, limit } };
}

/**
 * Resolve a restaurant id ('me' included) and require the caller to be
 * its restaurant admin or a super admin. Returns the real id.
 */
export async function requireRestaurantManageAccess(
  restaurants: Repository<Restaurant>,
  restaurantId: string,
  user: JwtPayload,
): Promise<string> {
  const id = await resolveRestaurantId(restaurants, restaurantId, user);
  const restaurant = await restaurants.findOne({ where: { id } });
  if (!restaurant) throw new NotFoundException('Restaurant ' + id + ' not found');
  if (user.role === 'super_admin') return id;
  if (user.role === 'restaurant_admin' && restaurant.adminUserId === user.sub) return id;
  throw new ForbiddenException('You do not manage this restaurant');
}

/** True when the caller is a super admin. */
export function requireSuperAdmin(user: JwtPayload): void {
  if (user.role !== 'super_admin') {
    throw new ForbiddenException('Only a super admin can do this');
  }
}

/** Parse an optional YYYY-MM-DD query value; throws on a bad date. */
export function parseDateParam(value: string | undefined, name: string): string | undefined {
  if (value === undefined) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value + 'T00:00:00Z'))) {
    throw new BadRequestException(name + ' must be a YYYY-MM-DD date');
  }
  return value;
}
