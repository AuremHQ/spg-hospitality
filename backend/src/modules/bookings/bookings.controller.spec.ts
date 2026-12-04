import type { JwtPayload } from '../auth/jwt.strategy';
import { BookingsController } from './bookings.controller';
import type { BookingsService } from './bookings.service';
import type { CreateBookingDto } from './dto/create-booking.dto';

function user(sub: string, role: string): JwtPayload {
  return { sub, role };
}

describe('BookingsController', () => {
  let service: jest.Mocked<BookingsService>;
  let controller: BookingsController;

  beforeEach(() => {
    service = {
      create: jest.fn(),
      getAvailability: jest.fn(),
      listMine: jest.fn(),
      listForRestaurant: jest.fn(),
      confirm: jest.fn(),
      cancel: jest.fn(),
      noShow: jest.fn(),
      complete: jest.fn(),
    } as unknown as jest.Mocked<BookingsService>;
    controller = new BookingsController(service);
  });

  it('create delegates to the service with dto + caller', async () => {
    const dto = { restaurantId: 'r-1' } as CreateBookingDto;
    const caller = user('u-1', 'customer');
    await controller.create(dto, caller);
    expect(service.create).toHaveBeenCalledWith(dto, caller);
  });

  it('availability delegates with restaurantId + date', async () => {
    await controller.availability('r-1', '2027-01-15');
    expect(service.getAvailability).toHaveBeenCalledWith('r-1', '2027-01-15');
  });

  it('mine lists the caller bookings', async () => {
    await controller.mine(user('u-1', 'customer'));
    expect(service.listMine).toHaveBeenCalledWith('u-1');
  });

  it('forRestaurant delegates with restaurant + caller', async () => {
    const caller = user('u-admin', 'restaurant_admin');
    await controller.forRestaurant('r-1', caller);
    expect(service.listForRestaurant).toHaveBeenCalledWith('r-1', caller);
  });

  it('confirm / cancel / no-show / complete delegate with id + caller', async () => {
    const caller = user('u-admin', 'restaurant_admin');
    await controller.confirm('b-1', caller);
    expect(service.confirm).toHaveBeenCalledWith('b-1', caller);
    await controller.cancel('b-1', { reason: 'Plans changed' }, user('u-1', 'customer'));
    expect(service.cancel).toHaveBeenCalledWith('b-1', user('u-1', 'customer'), 'Plans changed');
    await controller.noShow('b-1', caller);
    expect(service.noShow).toHaveBeenCalledWith('b-1', caller);
    await controller.complete('b-1', caller);
    expect(service.complete).toHaveBeenCalledWith('b-1', caller);
  });
});
