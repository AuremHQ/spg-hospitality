import type { JwtPayload } from '../auth/jwt.strategy';
import { OffersController } from './offers.controller';
import type { OffersService } from './offers.service';

describe('OffersController', () => {
  let service: jest.Mocked<OffersService>;
  let controller: OffersController;
  const admin = { sub: 'u-super', role: 'super_admin' } as JwtPayload;

  beforeEach(() => {
    service = {
      listPublic: jest.fn(),
      listForRestaurant: jest.fn(),
      listAll: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      expire: jest.fn(),
    } as unknown as jest.Mocked<OffersService>;
    controller = new OffersController(service);
  });

  it('delegates every endpoint with restaurant + dto + caller', async () => {
    const dto = { type: 'flat_pct', value: 10, validFrom: '2026-12-05', validTo: '2026-12-31' };
    await controller.listPublic('r-1', {});
    expect(service.listPublic).toHaveBeenCalledWith('r-1', {});
    await controller.listForRestaurant('r-1', admin);
    expect(service.listForRestaurant).toHaveBeenCalledWith('r-1', admin);
    await controller.listAll(admin, 'r-1');
    expect(service.listAll).toHaveBeenCalledWith(admin, 'r-1');
    await controller.create('r-1', dto, admin);
    expect(service.create).toHaveBeenCalledWith('r-1', dto, admin);
    await controller.update('r-1', 'o-1', { value: 20 }, admin);
    expect(service.update).toHaveBeenCalledWith('r-1', 'o-1', { value: 20 }, admin);
    await controller.expire('r-1', 'o-1', admin);
    expect(service.expire).toHaveBeenCalledWith('r-1', 'o-1', admin);
  });
});
