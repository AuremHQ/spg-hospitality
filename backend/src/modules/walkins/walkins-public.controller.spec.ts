import { WalkinsPublicController } from './walkins-public.controller';
import type { WalkinStatus, WalkinsService } from './walkins.service';

function status(overrides: Partial<WalkinStatus> = {}): WalkinStatus {
  return {
    id: 'w-1',
    restaurantId: 'r-moets',
    waitlistNumber: 2,
    position: 1,
    partySize: 2,
    status: 'waiting',
    estimatedWaitMinutes: 10,
    joinedAt: new Date('2026-12-04T12:00:00Z'),
    ...overrides,
  };
}

describe('WalkinsPublicController', () => {
  let service: jest.Mocked<WalkinsService>;
  let controller: WalkinsPublicController;

  beforeEach(() => {
    service = {
      status: jest.fn(),
      leavePublic: jest.fn(),
    } as unknown as jest.Mocked<WalkinsService>;
    controller = new WalkinsPublicController(service);
  });

  it('status delegates to the service with the walk-in id', async () => {
    service.status.mockResolvedValue(status());
    await expect(controller.status('w-1')).resolves.toEqual(status());
    expect(service.status).toHaveBeenCalledWith('w-1');
  });

  it('leave delegates to the service with the walk-in id', async () => {
    service.leavePublic.mockResolvedValue(status({ status: 'left', position: null }));
    await expect(controller.leave('w-1')).resolves.toEqual(
      expect.objectContaining({ status: 'left' }),
    );
    expect(service.leavePublic).toHaveBeenCalledWith('w-1');
  });
});
