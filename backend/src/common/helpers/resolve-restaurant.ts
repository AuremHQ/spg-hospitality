import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { Repository } from 'typeorm';
import type { Restaurant } from '../../database/entities/restaurant.entity';
import type { JwtPayload } from '../../modules/auth/jwt.strategy';

/**
 * Resolves a restaurant id from a route param, including the admin
 * panel's "me" convention (merge fix, Phase 4).
 *
 * The admin panel passes the literal id "me" for "my own restaurant"
 * (reviews, walk-ins, call logs). No backend module resolved it
 * before Phase 4, so every restaurant-admin list with "me" 404'd on
 * `findOne({ id: 'me' })`. This helper is the single place that
 * resolves it: a restaurant_admin's "me" is the restaurant whose
 * admin_user_id is the caller. A super_admin must pick a real
 * restaurant (their "me" is ambiguous); any other role may not use it.
 */
export async function resolveRestaurantId(
  restaurants: Repository<Restaurant>,
  restaurantId: string,
  user: JwtPayload,
): Promise<string> {
  if (restaurantId !== 'me') return restaurantId;
  if (user.role === 'super_admin') {
    throw new BadRequestException(
      'Pick a restaurant first — "me" does not apply to super admins',
    );
  }
  if (user.role !== 'restaurant_admin') {
    throw new ForbiddenException(`Role '${user.role}' has no restaurant`);
  }
  const restaurant = await restaurants.findOne({
    where: { adminUserId: user.sub },
  });
  if (!restaurant) {
    throw new NotFoundException('No restaurant is assigned to this admin');
  }
  return restaurant.id;
}
