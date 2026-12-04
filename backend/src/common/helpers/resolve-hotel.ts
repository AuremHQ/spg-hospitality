import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import type { Hotel } from '../../database/entities/hotel.entity';
import type { JwtPayload } from '../../modules/auth/jwt.strategy';

/**
 * Resolves a hotel id from a route param, including the admin panel's
 * "me" convention — mirrors resolve-restaurant.ts (Phase 4) for hotels.
 *
 * A hotel_admin's "me" is the hotel whose admin_user_id is the caller.
 * A super_admin must pick a real hotel (their "me" is ambiguous); any
 * other role may not use it.
 */
export async function resolveHotelId(
  hotels: Repository<Hotel>,
  hotelId: string,
  user: JwtPayload,
): Promise<string> {
  if (hotelId !== 'me') return hotelId;
  if (user.role === 'super_admin') {
    throw new BadRequestException('Pick a hotel first — "me" does not apply to super admins');
  }
  if (user.role !== 'hotel_admin') {
    throw new ForbiddenException(`Role '${user.role}' has no hotel`);
  }
  const hotel = await hotels.findOne({
    where: { adminUserId: user.sub },
  });
  if (!hotel) {
    throw new NotFoundException('No hotel is assigned to this admin');
  }
  return hotel.id;
}
