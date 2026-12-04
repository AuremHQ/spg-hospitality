import type { JwtPayload } from '../auth/jwt.strategy';
import { DisputesController } from './disputes.controller';
import type { DisputesService } from './disputes.service';

describe('DisputesController', () => {
  let service: jest.Mocked<DisputesService>;
  let controller: DisputesController;
  const admin = { sub: 'u-super', role: 'super_admin' } as JwtPayload;

  beforeEach(() => {
    service = {
      listDisputes: jest.fn(),
      getDispute: jest.fn(),
      resolveDispute: jest.fn(),
    } as unknown as jest.Mocked<DisputesService>;
    controller = new DisputesController(service);
  });

  it('delegates every endpoint with id/dto + caller', async () => {
    await controller.listDisputes(admin, 'r-1', 'false');
    expect(service.listDisputes).toHaveBeenCalledWith(admin, { restaurantId: 'r-1', resolved: 'false' });
    await controller.getDispute('pay-1', admin);
    expect(service.getDispute).toHaveBeenCalledWith('pay-1', admin);
    await controller.resolveDispute('pay-1', { resolutionNote: 'ok' }, admin);
    expect(service.resolveDispute).toHaveBeenCalledWith('pay-1', { resolutionNote: 'ok' }, admin);
  });
});
