import type { JwtPayload } from '../auth/jwt.strategy';
import { LoyaltyController } from './loyalty.controller';
import type { LoyaltyService } from './loyalty.service';

describe('LoyaltyController', () => {
  let service: jest.Mocked<LoyaltyService>;
  let controller: LoyaltyController;
  const customer = { sub: 'u-cust', role: 'customer' } as JwtPayload;
  const superAdmin = { sub: 'u-super', role: 'super_admin' } as JwtPayload;

  beforeEach(() => {
    service = {
      getOrCreateCode: jest.fn(),
      recordReferral: jest.fn(),
      listMine: jest.fn(),
      listAll: jest.fn(),
      rewardReferral: jest.fn(),
    } as unknown as jest.Mocked<LoyaltyService>;
    controller = new LoyaltyController(service);
  });

  it('delegates every endpoint with dto + caller', async () => {
    await controller.referralCode(customer);
    expect(service.getOrCreateCode).toHaveBeenCalledWith('u-cust');
    await controller.recordReferral({ code: 'SPG-ABC123' }, customer);
    expect(service.recordReferral).toHaveBeenCalledWith({ code: 'SPG-ABC123' }, customer);
    await controller.listMine(customer);
    expect(service.listMine).toHaveBeenCalledWith('u-cust');
    await controller.listAll(superAdmin);
    expect(service.listAll).toHaveBeenCalledWith(superAdmin);
    const dto = { restaurantId: 'r-1', type: 'flat_amt', value: 200 };
    await controller.rewardReferral('ref-1', dto, superAdmin);
    expect(service.rewardReferral).toHaveBeenCalledWith('ref-1', dto, superAdmin);
  });
});
