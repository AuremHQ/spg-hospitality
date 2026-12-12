import type { JwtPayload } from '../auth/jwt.strategy';
import { UsersController } from './users.controller';
import type { UsersService } from './users.service';

function user(sub: string, role: string): JwtPayload {
  return { sub, role };
}

describe('UsersController (Item 2 — PATCH /users/me)', () => {
  let service: jest.Mocked<UsersService>;
  let controller: UsersController;

  beforeEach(() => {
    service = {
      profile: jest.fn(),
      updateProfile: jest.fn(),
    } as unknown as jest.Mocked<UsersService>;
    controller = new UsersController(service);
  });

  it('me delegates with the caller id', async () => {
    await controller.me(user('u-1', 'customer'));
    expect(service.profile).toHaveBeenCalledWith('u-1');
  });

  it('updateMe delegates with caller id + dto', async () => {
    const dto = { role: 'guide', languages: ['English'], area: 'Mehrauli' };
    await controller.updateMe(user('u-1', 'customer'), dto as never);
    expect(service.updateProfile).toHaveBeenCalledWith('u-1', dto);
  });

  it('updateMe works for every role (guest/driver/company)', async () => {
    for (const role of ['customer', 'driver', 'company']) {
      const dto = { name: 'Test' };
      await controller.updateMe(user('u-1', role), dto as never);
      expect(service.updateProfile).toHaveBeenCalledWith('u-1', dto);
    }
  });
});
