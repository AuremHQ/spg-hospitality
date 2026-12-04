import type { JwtPayload } from '../auth/jwt.strategy';
import type { JoinWaitlistDto } from './dto/join-waitlist.dto';
import { WalkinsController } from './walkins.controller';
import type { WalkinsService } from './walkins.service';

function user(sub: string, role: string): JwtPayload {
  return { sub, role };
}

describe('WalkinsController', () => {
  let service: jest.Mocked<WalkinsService>;
  let controller: WalkinsController;

  beforeEach(() => {
    service = {
      join: jest.fn(),
      list: jest.fn(),
      call: jest.fn(),
      ready: jest.fn(),
      seated: jest.fn(),
      left: jest.fn(),
      expired: jest.fn(),
    } as unknown as jest.Mocked<WalkinsService>;
    controller = new WalkinsController(service);
  });

  it('join delegates to the service with restaurant + dto', async () => {
    const dto = { partySize: 2, guestName: 'Asha', guestPhone: '9876543210' } as JoinWaitlistDto;
    await controller.join('r-1', dto);
    expect(service.join).toHaveBeenCalledWith('r-1', dto);
  });

  it('list delegates to the service with restaurant + caller', async () => {
    const caller = user('u-admin', 'restaurant_admin');
    await controller.list('r-1', caller);
    expect(service.list).toHaveBeenCalledWith('r-1', caller);
  });

  it('call delegates with the walk-in id + caller', async () => {
    const caller = user('u-admin', 'restaurant_admin');
    await controller.call('w-1', caller);
    expect(service.call).toHaveBeenCalledWith('w-1', caller);
  });

  it('ready delegates with the walk-in id + caller', async () => {
    const caller = user('u-admin', 'restaurant_admin');
    await controller.ready('w-1', caller);
    expect(service.ready).toHaveBeenCalledWith('w-1', caller);
  });

  it('seated delegates with the walk-in id + caller', async () => {
    const caller = user('u-admin', 'restaurant_admin');
    await controller.seated('w-1', caller);
    expect(service.seated).toHaveBeenCalledWith('w-1', caller);
  });

  it('left delegates with the walk-in id + caller', async () => {
    const caller = user('u-admin', 'restaurant_admin');
    await controller.left('w-1', caller);
    expect(service.left).toHaveBeenCalledWith('w-1', caller);
  });

  it('expired delegates with the walk-in id + caller', async () => {
    const caller = user('u-super', 'super_admin');
    await controller.expired('w-1', caller);
    expect(service.expired).toHaveBeenCalledWith('w-1', caller);
  });
});
