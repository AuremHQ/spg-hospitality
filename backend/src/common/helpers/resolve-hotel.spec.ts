import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { Hotel } from '../../database/entities/hotel.entity';
import type { JwtPayload } from '../../modules/auth/jwt.strategy';
import { resolveHotelId } from './resolve-hotel';

function user(sub: string, role: string): JwtPayload {
  return { sub, role };
}

describe('resolveHotelId', () => {
  const hotel = { id: 'h-1', adminUserId: 'u-hotel-admin' } as Hotel;
  const hotels = { findOne: jest.fn() } as unknown as {
    findOne: jest.Mock;
  };

  beforeEach(() => jest.clearAllMocks());

  it('passes a real id through untouched', async () => {
    await expect(resolveHotelId(hotels as never, 'h-9', user('u-x', 'customer'))).resolves.toBe(
      'h-9',
    );
    expect(hotels.findOne).not.toHaveBeenCalled();
  });

  it('resolves "me" to the hotel admin’s own hotel', async () => {
    hotels.findOne.mockResolvedValue(hotel);
    await expect(
      resolveHotelId(hotels as never, 'me', user('u-hotel-admin', 'hotel_admin')),
    ).resolves.toBe('h-1');
    expect(hotels.findOne).toHaveBeenCalledWith({
      where: { adminUserId: 'u-hotel-admin' },
    });
  });

  it('refuses "me" for a super admin (ambiguous)', async () => {
    await expect(
      resolveHotelId(hotels as never, 'me', user('u-super', 'super_admin')),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses "me" for roles with no hotel', async () => {
    await expect(
      resolveHotelId(hotels as never, 'me', user('u-c', 'customer')),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('404s when the hotel admin has no hotel assigned', async () => {
    hotels.findOne.mockResolvedValue(null);
    await expect(
      resolveHotelId(hotels as never, 'me', user('u-hotel-admin', 'hotel_admin')),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
